import mongoose from 'mongoose'
import { Event, type IEvent, type EventType, type Placement } from '../models/index.js'
import { CacheService } from '../config/redis.js'
import { logger } from '../utils/logger.js'

export interface TrackingEvent {
  type: EventType
  itemId?: string
  itemIds?: string[]
  category?: string
  ts?: Date
  context?: {
    placement?: Placement
    referrer?: string
    durationMs?: number
    searchQuery?: string
    quantity?: number
    price?: number
    position?: number
    recommendationId?: string
    algorithm?: string
  }
}

export interface BatchEventsRequest {
  userId?: string
  sessionId: string
  deviceId?: string
  events: TrackingEvent[]
}

export interface TrackingStats {
  totalEvents: number
  eventsByType: Record<EventType, number>
  recentEventsPerMinute: number
}

export class TrackingService {
  private cache: CacheService | null
  private readonly STREAM_KEY = 'stream:events'
  private readonly TRENDING_GLOBAL_KEY = 'trending:global:24h'
  private readonly TRENDING_CATEGORY_PREFIX = 'trending:category:'

  constructor(cacheService?: CacheService) {
    this.cache = cacheService || null
  }

  async trackEvents(request: BatchEventsRequest): Promise<{ tracked: number; errors: number }> {
    const { userId, sessionId, deviceId, events } = request
    let tracked = 0
    let errors = 0

    const eventDocs: Partial<IEvent>[] = events.map((event) => ({
      userId: userId ? new mongoose.Types.ObjectId(userId) : undefined,
      sessionId,
      deviceId,
      type: event.type,
      itemId: event.itemId ? new mongoose.Types.ObjectId(event.itemId) : undefined,
      itemIds: event.itemIds?.map((id) => new mongoose.Types.ObjectId(id)),
      category: event.category,
      ts: event.ts || new Date(),
      context: event.context || {},
      processed: false,
    }))

    try {
      const result = await Event.insertMany(eventDocs, { ordered: false })
      tracked = result.length

      await this.updateTrendingScores(events)

      if (this.cache) {
        for (const event of events) {
          if (event.itemId) {
            await this.publishToStream({
              userId: userId || '',
              sessionId,
              type: event.type,
              itemId: event.itemId,
              category: event.category || '',
              ts: (event.ts || new Date()).toISOString(),
            })
          }
        }
      }

      logger.debug(`Tracked ${tracked} events for session ${sessionId}`)
    } catch (error) {
      if ((error as { writeErrors?: unknown[] }).writeErrors) {
        const writeErrors = (error as { writeErrors: unknown[] }).writeErrors
        tracked = events.length - writeErrors.length
        errors = writeErrors.length
        logger.warn(`Partial tracking success: ${tracked} tracked, ${errors} errors`)
      } else {
        logger.error('Event tracking failed:', error)
        throw error
      }
    }

    return { tracked, errors }
  }

  async trackSingleEvent(
    userId: string | undefined,
    sessionId: string,
    event: TrackingEvent
  ): Promise<IEvent> {
    const eventDoc = new Event({
      userId: userId ? new mongoose.Types.ObjectId(userId) : undefined,
      sessionId,
      type: event.type,
      itemId: event.itemId ? new mongoose.Types.ObjectId(event.itemId) : undefined,
      itemIds: event.itemIds?.map((id) => new mongoose.Types.ObjectId(id)),
      category: event.category,
      ts: event.ts || new Date(),
      context: event.context || {},
      processed: false,
    })

    await eventDoc.save()

    if (event.itemId && this.cache) {
      await this.updateTrendingScores([event])
    }

    return eventDoc
  }

  async getRecentEvents(
    userId?: string,
    sessionId?: string,
    limit = 50,
    types?: EventType[]
  ): Promise<IEvent[]> {
    const query: Record<string, unknown> = {}
    
    if (userId) {
      query.userId = new mongoose.Types.ObjectId(userId)
    } else if (sessionId) {
      query.sessionId = sessionId
    } else {
      return []
    }

    if (types && types.length > 0) {
      query.type = { $in: types }
    }

    return Event.find(query)
      .sort({ ts: -1 })
      .limit(limit)
      .populate('itemId', 'name category price thumbnail')
      .lean()
  }

  async getEventsByItem(
    itemId: string,
    limit = 100,
    types?: EventType[]
  ): Promise<IEvent[]> {
    const query: Record<string, unknown> = {
      itemId: new mongoose.Types.ObjectId(itemId),
    }

    if (types && types.length > 0) {
      query.type = { $in: types }
    }

    return Event.find(query)
      .sort({ ts: -1 })
      .limit(limit)
      .lean()
  }

  async getEventStats(
    userId?: string,
    sessionId?: string,
    since?: Date
  ): Promise<TrackingStats> {
    const match: Record<string, unknown> = {}
    
    if (userId) {
      match.userId = new mongoose.Types.ObjectId(userId)
    } else if (sessionId) {
      match.sessionId = sessionId
    }

    if (since) {
      match.ts = { $gte: since }
    }

    const stats = await Event.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
        },
      },
    ])

    const eventsByType: Record<EventType, number> = {} as Record<EventType, number>
    let totalEvents = 0

    for (const stat of stats) {
      eventsByType[stat._id as EventType] = stat.count
      totalEvents += stat.count
    }

    const oneMinuteAgo = new Date(Date.now() - 60000)
    const recentCount = await Event.countDocuments({
      ...match,
      ts: { $gte: oneMinuteAgo },
    })

    return {
      totalEvents,
      eventsByType,
      recentEventsPerMinute: recentCount,
    }
  }

  async getTrendingItems(category?: string, limit = 20): Promise<string[]> {
    if (!this.cache) {
      return this.getTrendingFromMongo(category, limit)
    }

    const key = category 
      ? `${this.TRENDING_CATEGORY_PREFIX}${category}:24h`
      : this.TRENDING_GLOBAL_KEY

    const items = await this.cache.zrevrange(key, 0, limit - 1)
    
    if (items.length === 0) {
      return this.getTrendingFromMongo(category, limit)
    }

    return items
  }

  async getTrendingWithScores(
    category?: string,
    limit = 20
  ): Promise<Array<{ itemId: string; score: number }>> {
    if (!this.cache) {
      const items = await this.getTrendingFromMongo(category, limit)
      return items.map((itemId, index) => ({ itemId, score: limit - index }))
    }

    const key = category 
      ? `${this.TRENDING_CATEGORY_PREFIX}${category}:24h`
      : this.TRENDING_GLOBAL_KEY

    const results = await this.cache.zrevrangeWithScores(key, 0, limit - 1)
    return results.map((r) => ({ itemId: r.member, score: r.score }))
  }

  private async updateTrendingScores(events: TrackingEvent[]): Promise<void> {
    if (!this.cache) return

    const scoreMap: Record<EventType, number> = {
      view: 1,
      click: 2,
      add_to_cart: 5,
      purchase: 10,
      wishlist_add: 3,
      share: 2,
      review: 4,
      view_time: 0.5,
      search: 0,
      remove_from_cart: -2,
      wishlist_remove: -1,
    }

    for (const event of events) {
      if (!event.itemId) continue

      const score = scoreMap[event.type] || 0
      if (score === 0) continue

      await this.cache.zincrby(this.TRENDING_GLOBAL_KEY, score, event.itemId)

      if (event.category) {
        const categoryKey = `${this.TRENDING_CATEGORY_PREFIX}${event.category}:24h`
        await this.cache.zincrby(categoryKey, score, event.itemId)
        await this.cache.expire(categoryKey, 86400)
      }
    }

    await this.cache.expire(this.TRENDING_GLOBAL_KEY, 86400)
  }

  private async publishToStream(event: Record<string, string>): Promise<void> {
    if (!this.cache) return

    try {
      await this.cache.xadd(this.STREAM_KEY, event)
    } catch (error) {
      logger.error('Failed to publish event to stream:', error)
    }
  }

  private async getTrendingFromMongo(category?: string, limit = 20): Promise<string[]> {
    const match: Record<string, unknown> = {
      ts: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      type: { $in: ['view', 'click', 'add_to_cart', 'purchase'] },
    }

    if (category) {
      match.category = category
    }

    const results = await Event.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$itemId',
          score: {
            $sum: {
              $switch: {
                branches: [
                  { case: { $eq: ['$type', 'purchase'] }, then: 10 },
                  { case: { $eq: ['$type', 'add_to_cart'] }, then: 5 },
                  { case: { $eq: ['$type', 'click'] }, then: 2 },
                  { case: { $eq: ['$type', 'view'] }, then: 1 },
                ],
                default: 0,
              },
            },
          },
        },
      },
      { $sort: { score: -1 } },
      { $limit: limit },
    ])

    return results.map((r) => r._id.toString())
  }
}
