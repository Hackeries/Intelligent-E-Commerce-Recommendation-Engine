import mongoose from 'mongoose'
import { config } from './config/index.js'
import { connectDatabase } from './config/database.js'
import { getRedisClient, CacheService } from './config/redis.js'
import { 
  Event, 
  UserFeatures, 
  ItemAssociation,
  Product,
} from './models/index.js'
import { GeminiService } from './services/gemini.service.js'
import { logger } from './utils/logger.js'

const BATCH_SIZE = 100
const PROCESSING_INTERVAL_MS = 5000
const TRENDING_DECAY_INTERVAL_MS = 60 * 60 * 1000
const MAX_LAST_ITEMS = 50

class EventProcessor {
  private redis: ReturnType<typeof getRedisClient>
  private cache: CacheService
  private geminiService: GeminiService
  private isRunning = false

  constructor() {
    this.redis = getRedisClient()
    this.cache = new CacheService(this.redis)
    this.geminiService = new GeminiService(this.cache)
  }

  async start(): Promise<void> {
    logger.info('Starting event processor worker...')
    
    await connectDatabase()
    await this.redis.connect().catch(() => {
      logger.warn('Redis not available, running in degraded mode')
    })

    this.isRunning = true

    this.processEvents()
    this.runTrendingDecay()

    logger.info('Event processor worker started')
  }

  async stop(): Promise<void> {
    this.isRunning = false
    logger.info('Event processor worker stopped')
  }

  private async processEvents(): Promise<void> {
    while (this.isRunning) {
      try {
        const events = await Event.find({
          processed: false,
        })
          .sort({ ts: 1 })
          .limit(BATCH_SIZE)
          .lean()

        if (events.length > 0) {
          logger.info(`Processing ${events.length} events`)

          for (const event of events) {
            try {
              await this.processEvent(event)
              
              await Event.findByIdAndUpdate(event._id, {
                processed: true,
                processedAt: new Date(),
              })
            } catch (error) {
              logger.error(`Failed to process event ${event._id}:`, error)
            }
          }

          logger.info(`Processed ${events.length} events`)
        }
      } catch (error) {
        logger.error('Event processing batch failed:', error)
      }

      await this.sleep(PROCESSING_INTERVAL_MS)
    }
  }

  private async processEvent(event: typeof Event.prototype): Promise<void> {
    if (!event.userId && !event.sessionId) return

    if (event.userId) {
      await this.updateUserFeatures(event)
    }

    if (event.itemId && ['view', 'purchase'].includes(event.type)) {
      await this.updateItemAssociations(event)
    }

    if (event.type === 'purchase' && event.itemIds && event.itemIds.length > 1) {
      await this.updateCoPurchases(event.itemIds)
    }
  }

  private async updateUserFeatures(event: typeof Event.prototype): Promise<void> {
    const userId = event.userId

    let features = await UserFeatures.findOne({ userId })

    if (!features) {
      features = new UserFeatures({
        userId,
        categoryAffinity: new Map(),
        itemAffinity: new Map(),
        brandAffinity: new Map(),
        priceRange: { min: 0, max: 0, average: 0 },
        lastViewedItems: [],
        lastPurchasedItems: [],
        lastSearchQueries: [],
        segments: ['new_user'],
      })
    }

    const eventWeights: Record<string, number> = {
      view: 1,
      click: 2,
      add_to_cart: 5,
      purchase: 10,
      wishlist_add: 3,
      view_time: 0.5,
    }

    const weight = eventWeights[event.type] || 0

    if (event.category) {
      const currentAffinity = features.categoryAffinity.get(event.category) || 0
      features.categoryAffinity.set(event.category, currentAffinity + weight)
    }

    if (event.itemId) {
      const itemIdStr = event.itemId.toString()
      const currentAffinity = features.itemAffinity.get(itemIdStr) || 0
      features.itemAffinity.set(itemIdStr, currentAffinity + weight)

      const product = await Product.findById(event.itemId).lean()
      if (product) {
        if (product.attributes.brand) {
          const currentBrandAffinity = features.brandAffinity.get(product.attributes.brand) || 0
          features.brandAffinity.set(product.attributes.brand, currentBrandAffinity + weight)
        }

        if (event.type === 'view') {
          features.lastViewedItems = [
            event.itemId,
            ...features.lastViewedItems.filter(id => id.toString() !== itemIdStr),
          ].slice(0, MAX_LAST_ITEMS)
          features.totalViews = (features.totalViews || 0) + 1
        }

        if (event.type === 'click') {
          features.totalClicks = (features.totalClicks || 0) + 1
        }

        if (event.type === 'add_to_cart') {
          features.totalCartAdds = (features.totalCartAdds || 0) + 1
        }

        if (event.type === 'purchase') {
          features.lastPurchasedItems = [
            event.itemId,
            ...features.lastPurchasedItems.filter(id => id.toString() !== itemIdStr),
          ].slice(0, MAX_LAST_ITEMS)
          features.totalOrders = (features.totalOrders || 0) + 1

          if (event.context?.price) {
            const prices = [
              features.priceRange.average || 0,
              event.context.price,
            ].filter(p => p > 0)
            
            features.priceRange = {
              min: Math.min(features.priceRange.min || Infinity, event.context.price),
              max: Math.max(features.priceRange.max || 0, event.context.price),
              average: prices.reduce((a, b) => a + b, 0) / prices.length,
            }
          }
        }
      }
    }

    if (event.type === 'search' && event.context?.searchQuery) {
      features.lastSearchQueries = [
        event.context.searchQuery,
        ...features.lastSearchQueries.filter(q => q !== event.context?.searchQuery),
      ].slice(0, 20)
    }

    if (event.context?.durationMs) {
      const sessions = features.totalViews || 1
      const currentTotal = (features.averageSessionDuration || 0) * sessions
      features.averageSessionDuration = (currentTotal + event.context.durationMs) / (sessions + 1)
    }

    features.lastUpdatedAt = new Date()

    const topCategories = Array.from(features.categoryAffinity.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([cat]) => cat)
    features.lastActiveCategories = topCategories

    const topBrands = Array.from(features.brandAffinity.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([brand]) => brand)
    features.preferredBrands = topBrands

    if (features.totalOrders >= 5) {
      await this.updateUserSegments(features)
    }

    await features.save()

    await this.cache.del(`user:features:${userId}`)
  }

  private async updateUserSegments(features: typeof UserFeatures.prototype): Promise<void> {
    const segments: string[] = []

    if (features.totalOrders >= 10) segments.push('frequent_buyer')
    else if (features.totalOrders >= 3) segments.push('regular_buyer')
    else segments.push('new_user')

    if (features.averageOrderValue > 200) segments.push('premium_shopper')
    else if (features.averageOrderValue < 50) segments.push('bargain_hunter')

    const topCategories = features.lastActiveCategories || []
    if (topCategories.includes('electronics')) segments.push('tech_enthusiast')
    if (topCategories.includes('fashion') || topCategories.includes('clothing')) segments.push('fashion_forward')
    if (topCategories.includes('sports') || topCategories.includes('fitness')) segments.push('sports_lover')
    if (topCategories.includes('home') || topCategories.includes('furniture')) segments.push('home_decorator')

    if (features.totalViews > 100 && features.totalOrders < 3) segments.push('casual_browser')

    const conversionRate = features.totalOrders / Math.max(features.totalViews, 1)
    if (conversionRate > 0.1) segments.push('high_converter')

    if (this.geminiService.isAvailable() && features.totalOrders >= 5) {
      try {
        const categoryAffinity: Record<string, number> = {}
        features.categoryAffinity.forEach((value, key) => {
          categoryAffinity[key] = value
        })

        const aiSegments = await this.geminiService.generateUserSegments(
          categoryAffinity,
          features.totalOrders,
          features.averageOrderValue
        )
        segments.push(...aiSegments)
      } catch (error) {
        logger.debug('Failed to generate AI segments:', error)
      }
    }

    features.segments = [...new Set(segments)]
  }

  private async updateItemAssociations(event: typeof Event.prototype): Promise<void> {
    if (!event.userId || !event.itemId) return

    const recentEvents = await Event.find({
      userId: event.userId,
      type: { $in: ['view', 'purchase'] },
      itemId: { $ne: event.itemId },
      ts: { $gte: new Date(event.ts.getTime() - 30 * 60 * 1000) },
    })
      .sort({ ts: -1 })
      .limit(10)
      .lean()

    if (recentEvents.length === 0) return

    const product = await Product.findById(event.itemId).lean()
    if (!product) return

    let association = await ItemAssociation.findOne({ itemId: event.itemId })

    if (!association) {
      association = new ItemAssociation({
        itemId: event.itemId,
        category: product.category,
        associations: [],
      })
    }

    for (const recentEvent of recentEvents) {
      if (!recentEvent.itemId) continue

      const relatedId = recentEvent.itemId
      const existingIndex = association.associations.findIndex(
        a => a.relatedItemId.toString() === relatedId.toString()
      )

      const scoreIncrement = event.type === 'purchase' ? 5 : 1

      if (existingIndex >= 0) {
        association.associations[existingIndex].score += scoreIncrement
        if (event.type === 'view') {
          association.associations[existingIndex].coViewCount += 1
        } else {
          association.associations[existingIndex].coPurchaseCount += 1
        }
        association.associations[existingIndex].lastUpdatedAt = new Date()
      } else {
        association.associations.push({
          relatedItemId: relatedId,
          score: scoreIncrement,
          coViewCount: event.type === 'view' ? 1 : 0,
          coPurchaseCount: event.type === 'purchase' ? 1 : 0,
          lastUpdatedAt: new Date(),
        })
        association.totalAssociations += 1
      }
    }

    if (association.associations.length > 100) {
      association.associations = association.associations
        .sort((a, b) => b.score - a.score)
        .slice(0, 100)
      association.totalAssociations = association.associations.length
    }

    association.lastCalculatedAt = new Date()
    await association.save()
  }

  private async updateCoPurchases(itemIds: mongoose.Types.ObjectId[]): Promise<void> {
    for (let i = 0; i < itemIds.length; i++) {
      for (let j = i + 1; j < itemIds.length; j++) {
        await this.linkCoPurchase(itemIds[i], itemIds[j])
        await this.linkCoPurchase(itemIds[j], itemIds[i])
      }
    }
  }

  private async linkCoPurchase(
    itemId: mongoose.Types.ObjectId,
    relatedId: mongoose.Types.ObjectId
  ): Promise<void> {
    const product = await Product.findById(itemId).lean()
    if (!product) return

    await ItemAssociation.findOneAndUpdate(
      { itemId },
      {
        $setOnInsert: {
          category: product.category,
          associations: [],
          totalAssociations: 0,
        },
      },
      { upsert: true, new: true }
    )

    await ItemAssociation.updateOne(
      { itemId, 'associations.relatedItemId': relatedId },
      {
        $inc: {
          'associations.$.score': 10,
          'associations.$.coPurchaseCount': 1,
        },
        $set: {
          'associations.$.lastUpdatedAt': new Date(),
          lastCalculatedAt: new Date(),
        },
      }
    )

    const updateResult = await ItemAssociation.updateOne(
      { itemId, 'associations.relatedItemId': { $ne: relatedId } },
      {
        $push: {
          associations: {
            relatedItemId: relatedId,
            score: 10,
            coViewCount: 0,
            coPurchaseCount: 1,
            lastUpdatedAt: new Date(),
          },
        },
        $inc: { totalAssociations: 1 },
        $set: { lastCalculatedAt: new Date() },
      }
    )

    if (updateResult.modifiedCount === 0) {
      await ItemAssociation.updateOne(
        { itemId },
        {
          $addToSet: {
            associations: {
              relatedItemId: relatedId,
              score: 10,
              coViewCount: 0,
              coPurchaseCount: 1,
              lastUpdatedAt: new Date(),
            },
          },
          $set: { lastCalculatedAt: new Date() },
        }
      )
    }
  }

  private async runTrendingDecay(): Promise<void> {
    while (this.isRunning) {
      await this.sleep(TRENDING_DECAY_INTERVAL_MS)

      try {
        logger.info('Running trending score decay...')

        const keys = await this.redis.keys('trending:*')
        
        for (const key of keys) {
          const items = await this.redis.zrevrangeWithScores(key, 0, -1)
          
          for (let i = 0; i < items.length; i += 2) {
            const member = items[i]
            const score = parseFloat(items[i + 1])
            const newScore = score * 0.95
            
            if (newScore < 1) {
              await this.redis.zrem(key, member)
            } else {
              await this.redis.zadd(key, newScore, member)
            }
          }
        }

        logger.info(`Decayed scores for ${keys.length} trending keys`)
      } catch (error) {
        logger.error('Trending decay failed:', error)
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
}

const processor = new EventProcessor()

const gracefulShutdown = async (signal: string) => {
  logger.info(`${signal} received. Shutting down worker...`)
  await processor.stop()
  process.exit(0)
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => gracefulShutdown('SIGINT'))

processor.start().catch(error => {
  logger.error('Worker failed to start:', error)
  process.exit(1)
})
