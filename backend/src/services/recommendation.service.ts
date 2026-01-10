import mongoose from 'mongoose'
import { 
  Product, 
  UserFeatures, 
  ItemAssociation, 
  RecommendationLog,
  type IProduct,
  type IUserFeatures,
  type Placement,
  type Algorithm,
} from '../models/index.js'
import { GeminiService, type UserContext, type ProductSummary } from './gemini.service.js'
import { TrackingService } from './tracking.service.js'
import { CacheService } from '../config/redis.js'
import { config } from '../config/index.js'
import { logger } from '../utils/logger.js'

export interface RecommendationRequest {
  userId?: string
  sessionId: string
  placement: Placement
  seedItemId?: string
  category?: string
  limit?: number
  algorithm?: Algorithm
  excludeItemIds?: string[]
  abTestGroup?: string
}

export interface RecommendedItem {
  _id: string
  name: string
  category: string
  price: number
  originalPrice?: number
  discount?: number
  thumbnail: string
  rating: { average: number; count: number }
  score: number
  reason?: string
}

export interface RecommendationResponse {
  placement: Placement
  algorithm: Algorithm
  geminiUsed: boolean
  items: RecommendedItem[]
  explanation?: string
  metadata: {
    candidateCount: number
    latencyMs: number
    cacheHit: boolean
    geminiLatencyMs?: number
  }
  recommendationId: string
}

export class RecommendationService {
  private geminiService: GeminiService
  private trackingService: TrackingService
  private cache: CacheService | null

  constructor(
    geminiService: GeminiService,
    trackingService: TrackingService,
    cacheService?: CacheService
  ) {
    this.geminiService = geminiService
    this.trackingService = trackingService
    this.cache = cacheService || null
  }

  async getRecommendations(request: RecommendationRequest): Promise<RecommendationResponse> {
    const startTime = Date.now()
    const {
      userId,
      sessionId,
      placement,
      seedItemId,
      category,
      limit = config.recommendations.resultLimit,
      algorithm,
      excludeItemIds = [],
      abTestGroup,
    } = request

    const cacheKey = this.buildCacheKey(request)
    if (this.cache) {
      const cached = await this.cache.get<RecommendationResponse>(cacheKey)
      if (cached) {
        logger.debug('Recommendation cache hit', { placement, userId })
        return {
          ...cached,
          metadata: { ...cached.metadata, cacheHit: true, latencyMs: Date.now() - startTime },
        }
      }
    }

    const userFeatures = userId 
      ? await this.getUserFeatures(userId)
      : null

    const candidates = await this.generateCandidates(
      userFeatures,
      placement,
      seedItemId,
      category,
      excludeItemIds
    )

    if (candidates.length === 0) {
      return this.emptyResponse(placement, startTime)
    }

    const scoredCandidates = this.scoreAndRank(candidates, userFeatures, placement)

    let finalItems = scoredCandidates.slice(0, limit)
    let usedAlgorithm: Algorithm = algorithm || 'hybrid'
    let geminiUsed = false
    let explanation: string | undefined
    let geminiLatencyMs: number | undefined

    if (this.geminiService.isAvailable() && config.features.geminiRerank && !algorithm) {
      const userContext = this.buildUserContext(userFeatures)
      const productSummaries = this.buildProductSummaries(scoredCandidates.slice(0, 30))
      
      const seedProduct = seedItemId 
        ? candidates.find(c => c._id.toString() === seedItemId)
        : undefined

      const geminiResult = await this.geminiService.rerankProducts(
        userContext,
        productSummaries,
        placement,
        seedProduct?.name
      )

      if (geminiResult) {
        geminiUsed = true
        usedAlgorithm = 'gemini_rerank'
        geminiLatencyMs = geminiResult.latencyMs
        explanation = geminiResult.explanation

        const rerankedItems: typeof scoredCandidates = []
        for (let i = 0; i < geminiResult.rankedItemIds.length && rerankedItems.length < limit; i++) {
          const itemId = geminiResult.rankedItemIds[i]
          const item = scoredCandidates.find(c => c._id.toString() === itemId)
          if (item) {
            rerankedItems.push({
              ...item,
              score: geminiResult.scores[i] || item.score,
            })
          }
        }

        finalItems = rerankedItems
      }
    }

    const response: RecommendationResponse = {
      placement,
      algorithm: usedAlgorithm,
      geminiUsed,
      items: finalItems.map((item) => ({
        _id: item._id.toString(),
        name: item.name,
        category: item.category,
        price: item.price,
        originalPrice: item.originalPrice,
        discount: item.discount,
        thumbnail: item.thumbnail,
        rating: item.rating,
        score: item.score,
      })),
      explanation: config.features.explanations ? explanation : undefined,
      metadata: {
        candidateCount: candidates.length,
        latencyMs: Date.now() - startTime,
        cacheHit: false,
        geminiLatencyMs,
      },
      recommendationId: this.generateRecommendationId(),
    }

    if (this.cache) {
      await this.cache.set(cacheKey, response, config.recommendations.cacheTtlSeconds)
    }

    this.logRecommendation(
      userId,
      sessionId,
      response,
      seedItemId,
      category,
      abTestGroup
    ).catch((err) => logger.error('Failed to log recommendation:', err))

    return response
  }

  async getSimilarItems(itemId: string, limit = 10): Promise<RecommendedItem[]> {
    const associations = await ItemAssociation.findOne({ 
      itemId: new mongoose.Types.ObjectId(itemId) 
    })

    if (!associations || associations.associations.length === 0) {
      const product = await Product.findById(itemId)
      if (!product) return []

      const similar = await Product.find({
        _id: { $ne: itemId },
        category: product.category,
        isActive: true,
        'inventory.available': { $gt: 0 },
      })
        .sort({ 'rating.average': -1, purchaseCount: -1 })
        .limit(limit)
        .lean()

      return similar.map((p, i) => this.toRecommendedItem(p, 1 - i * 0.05))
    }

    const topAssociations = associations.associations
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)

    const products = await Product.find({
      _id: { $in: topAssociations.map(a => a.relatedItemId) },
      isActive: true,
      'inventory.available': { $gt: 0 },
    }).lean()

    const productMap = new Map(products.map(p => [p._id.toString(), p]))
    
    return topAssociations
      .map(assoc => {
        const product = productMap.get(assoc.relatedItemId.toString())
        if (!product) return null
        return this.toRecommendedItem(product, assoc.score / 100)
      })
      .filter((item): item is RecommendedItem => item !== null)
  }

  async getFrequentlyBoughtTogether(itemId: string, limit = 5): Promise<RecommendedItem[]> {
    const associations = await ItemAssociation.findOne({
      itemId: new mongoose.Types.ObjectId(itemId),
    })

    if (!associations) return []

    const purchaseAssociations = associations.associations
      .filter(a => a.coPurchaseCount > 0)
      .sort((a, b) => b.coPurchaseCount - a.coPurchaseCount)
      .slice(0, limit)

    const products = await Product.find({
      _id: { $in: purchaseAssociations.map(a => a.relatedItemId) },
      isActive: true,
      'inventory.available': { $gt: 0 },
    }).lean()

    const productMap = new Map(products.map(p => [p._id.toString(), p]))

    return purchaseAssociations
      .map(assoc => {
        const product = productMap.get(assoc.relatedItemId.toString())
        if (!product) return null
        return this.toRecommendedItem(product, assoc.coPurchaseCount / 10)
      })
      .filter((item): item is RecommendedItem => item !== null)
  }

  async getTrendingProducts(category?: string, limit = 10): Promise<RecommendedItem[]> {
    const trendingIds = await this.trackingService.getTrendingItems(category, limit)
    
    if (trendingIds.length === 0) {
      const products = await Product.find({
        isActive: true,
        'inventory.available': { $gt: 0 },
        ...(category ? { category } : {}),
      })
        .sort({ purchaseCount: -1, viewCount: -1 })
        .limit(limit)
        .lean()

      return products.map((p, i) => this.toRecommendedItem(p, 1 - i * 0.05))
    }

    const products = await Product.find({
      _id: { $in: trendingIds.map(id => new mongoose.Types.ObjectId(id)) },
      isActive: true,
    }).lean()

    const productMap = new Map(products.map(p => [p._id.toString(), p]))
    
    return trendingIds
      .map((id, index) => {
        const product = productMap.get(id)
        if (!product) return null
        return this.toRecommendedItem(product, 1 - index * 0.03)
      })
      .filter((item): item is RecommendedItem => item !== null)
  }

  async getPersonalizedForYou(userId: string, limit = 10): Promise<RecommendedItem[]> {
    const response = await this.getRecommendations({
      userId,
      sessionId: `user_${userId}`,
      placement: 'home',
      limit,
    })

    return response.items
  }

  private async getUserFeatures(userId: string): Promise<IUserFeatures | null> {
    const cacheKey = `user:features:${userId}`
    
    if (this.cache) {
      const cached = await this.cache.get<IUserFeatures>(cacheKey)
      if (cached) return cached
    }

    const features = await UserFeatures.findOne({ 
      userId: new mongoose.Types.ObjectId(userId) 
    }).lean()

    if (features && this.cache) {
      await this.cache.set(cacheKey, features, 900)
    }

    return features
  }

  private async generateCandidates(
    userFeatures: IUserFeatures | null,
    placement: Placement,
    seedItemId?: string,
    category?: string,
    excludeItemIds: string[] = []
  ): Promise<(IProduct & { score: number })[]> {
    const candidateLimit = config.recommendations.candidateLimit
    const excludeIds = excludeItemIds.map(id => new mongoose.Types.ObjectId(id))
    const candidates: (IProduct & { score: number })[] = []

    const baseQuery = {
      isActive: true,
      'inventory.available': { $gt: 0 },
      _id: { $nin: excludeIds },
    }

    if (seedItemId) {
      const similarItems = await this.fetchSimilarItems(seedItemId, candidateLimit / 2)
      candidates.push(...similarItems)
    }

    if (userFeatures) {
      const personalizedItems = await this.fetchPersonalizedItems(userFeatures, candidateLimit / 3, excludeIds)
      candidates.push(...personalizedItems)
    }

    if (category) {
      const categoryItems = await Product.find({
        ...baseQuery,
        category,
        _id: { $nin: [...excludeIds, ...candidates.map(c => c._id)] },
      })
        .sort({ 'rating.average': -1, purchaseCount: -1 })
        .limit(candidateLimit / 4)
        .lean()

      candidates.push(...categoryItems.map(p => ({ ...p, score: 0.5 })))
    }

    const trendingItems = await this.fetchTrendingItems(candidateLimit / 4, [
      ...excludeIds,
      ...candidates.map(c => c._id),
    ])
    candidates.push(...trendingItems)

    if (candidates.length < candidateLimit / 2) {
      const popularItems = await Product.find({
        ...baseQuery,
        _id: { $nin: [...excludeIds, ...candidates.map(c => c._id)] },
      })
        .sort({ purchaseCount: -1, 'rating.average': -1 })
        .limit(candidateLimit - candidates.length)
        .lean()

      candidates.push(...popularItems.map(p => ({ ...p, score: 0.3 })))
    }

    const uniqueCandidates = this.deduplicateCandidates(candidates)
    
    return uniqueCandidates.slice(0, candidateLimit)
  }

  private async fetchSimilarItems(
    itemId: string,
    limit: number
  ): Promise<(IProduct & { score: number })[]> {
    const associations = await ItemAssociation.findOne({
      itemId: new mongoose.Types.ObjectId(itemId),
    })

    if (!associations || associations.associations.length === 0) {
      const product = await Product.findById(itemId)
      if (!product) return []

      const similar = await Product.find({
        category: product.category,
        _id: { $ne: itemId },
        isActive: true,
        'inventory.available': { $gt: 0 },
      })
        .sort({ 'rating.average': -1 })
        .limit(limit)
        .lean()

      return similar.map(p => ({ ...p, score: 0.7 }))
    }

    const topRelated = associations.associations
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)

    const products = await Product.find({
      _id: { $in: topRelated.map(a => a.relatedItemId) },
      isActive: true,
      'inventory.available': { $gt: 0 },
    }).lean()

    const productMap = new Map(products.map(p => [p._id.toString(), p]))

    return topRelated
      .map(assoc => {
        const product = productMap.get(assoc.relatedItemId.toString())
        if (!product) return null
        return { ...product, score: Math.min(assoc.score / 50, 1) }
      })
      .filter((p): p is (IProduct & { score: number }) => p !== null)
  }

  private async fetchPersonalizedItems(
    userFeatures: IUserFeatures,
    limit: number,
    excludeIds: mongoose.Types.ObjectId[]
  ): Promise<(IProduct & { score: number })[]> {
    const topCategories = Array.from(userFeatures.categoryAffinity?.entries() || [])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([cat]) => cat)

    const topBrands = Array.from(userFeatures.brandAffinity?.entries() || [])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([brand]) => brand)

    if (topCategories.length === 0) return []

    const products = await Product.find({
      isActive: true,
      'inventory.available': { $gt: 0 },
      _id: { $nin: excludeIds },
      $or: [
        { category: { $in: topCategories } },
        { 'attributes.brand': { $in: topBrands } },
      ],
    })
      .sort({ 'rating.average': -1, purchaseCount: -1 })
      .limit(limit)
      .lean()

    return products.map(p => {
      let score = 0.5
      const catAffinity = userFeatures.categoryAffinity?.get(p.category) || 0
      const brandAffinity = userFeatures.brandAffinity?.get(p.attributes.brand || '') || 0
      score += catAffinity / 100
      score += brandAffinity / 100
      return { ...p, score: Math.min(score, 1) }
    })
  }

  private async fetchTrendingItems(
    limit: number,
    excludeIds: mongoose.Types.ObjectId[]
  ): Promise<(IProduct & { score: number })[]> {
    const trendingIds = await this.trackingService.getTrendingItems(undefined, limit * 2)
    
    const validIds = trendingIds
      .filter(id => !excludeIds.some(e => e.toString() === id))
      .slice(0, limit)

    if (validIds.length === 0) return []

    const products = await Product.find({
      _id: { $in: validIds.map(id => new mongoose.Types.ObjectId(id)) },
      isActive: true,
      'inventory.available': { $gt: 0 },
    }).lean()

    const productMap = new Map(products.map(p => [p._id.toString(), p]))

    return validIds
      .map((id, index) => {
        const product = productMap.get(id)
        if (!product) return null
        return { ...product, score: 0.8 - index * 0.02 }
      })
      .filter((p): p is (IProduct & { score: number }) => p !== null)
  }

  private scoreAndRank(
    candidates: (IProduct & { score: number })[],
    userFeatures: IUserFeatures | null,
    placement: Placement
  ): (IProduct & { score: number })[] {
    const weights = this.getPlacementWeights(placement)

    return candidates
      .map(product => {
        let score = product.score

        score += (product.rating.average / 5) * weights.rating
        score += Math.min(product.purchaseCount / 1000, 1) * weights.popularity

        if (product.discount && product.discount > 0) {
          score += (product.discount / 100) * weights.discount
        }

        if (product.inventory.available < 10) {
          score += 0.1 * weights.scarcity
        }

        if (userFeatures) {
          const catAffinity = userFeatures.categoryAffinity?.get(product.category) || 0
          score += (catAffinity / 100) * weights.personalization
          
          const priceRange = userFeatures.priceRange
          if (priceRange && priceRange.average > 0) {
            const priceDiff = Math.abs(product.price - priceRange.average)
            const priceScore = Math.max(0, 1 - priceDiff / priceRange.average)
            score += priceScore * 0.1
          }
        }

        const daysSinceCreated = (Date.now() - product.createdAt.getTime()) / (1000 * 60 * 60 * 24)
        if (daysSinceCreated < 30) {
          score += (1 - daysSinceCreated / 30) * weights.recency
        }

        return { ...product, score: Math.min(score, 2) }
      })
      .sort((a, b) => b.score - a.score)
  }

  private getPlacementWeights(placement: Placement): Record<string, number> {
    const weights: Record<Placement, Record<string, number>> = {
      home: { rating: 0.2, popularity: 0.3, discount: 0.1, scarcity: 0.05, personalization: 0.3, recency: 0.1 },
      pdp: { rating: 0.3, popularity: 0.2, discount: 0.1, scarcity: 0.1, personalization: 0.2, recency: 0.05 },
      plp: { rating: 0.25, popularity: 0.25, discount: 0.15, scarcity: 0.05, personalization: 0.2, recency: 0.1 },
      cart: { rating: 0.2, popularity: 0.3, discount: 0.2, scarcity: 0.1, personalization: 0.1, recency: 0.05 },
      checkout: { rating: 0.15, popularity: 0.35, discount: 0.25, scarcity: 0.1, personalization: 0.1, recency: 0.05 },
      search_results: { rating: 0.3, popularity: 0.2, discount: 0.1, scarcity: 0.05, personalization: 0.25, recency: 0.1 },
      recommendations: { rating: 0.2, popularity: 0.2, discount: 0.1, scarcity: 0.05, personalization: 0.4, recency: 0.1 },
      email: { rating: 0.2, popularity: 0.25, discount: 0.2, scarcity: 0.1, personalization: 0.2, recency: 0.05 },
      external: { rating: 0.25, popularity: 0.35, discount: 0.15, scarcity: 0.05, personalization: 0.1, recency: 0.1 },
    }

    return weights[placement] || weights.home
  }

  private deduplicateCandidates(candidates: (IProduct & { score: number })[]): (IProduct & { score: number })[] {
    const seen = new Set<string>()
    return candidates.filter(c => {
      const id = c._id.toString()
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
  }

  private buildUserContext(userFeatures: IUserFeatures | null): UserContext {
    if (!userFeatures) {
      return {
        segments: ['new_user'],
        topCategories: [],
        priceRange: { min: 0, max: 500, average: 100 },
        recentViews: [],
        recentPurchases: [],
        preferredBrands: [],
      }
    }

    const topCategories = Array.from(userFeatures.categoryAffinity?.entries() || [])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([cat]) => cat)

    const preferredBrands = Array.from(userFeatures.brandAffinity?.entries() || [])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([brand]) => brand)

    return {
      segments: userFeatures.segments || [],
      topCategories,
      priceRange: userFeatures.priceRange || { min: 0, max: 500, average: 100 },
      recentViews: (userFeatures.lastViewedItems || []).slice(0, 5).map(id => id.toString()),
      recentPurchases: (userFeatures.lastPurchasedItems || []).slice(0, 3).map(id => id.toString()),
      preferredBrands,
    }
  }

  private buildProductSummaries(products: (IProduct & { score: number })[]): ProductSummary[] {
    return products.map(p => ({
      id: p._id.toString(),
      name: p.name,
      category: p.category,
      price: p.price,
      brand: p.attributes.brand,
      rating: p.rating.average,
    }))
  }

  private toRecommendedItem(product: IProduct, score: number): RecommendedItem {
    return {
      _id: product._id.toString(),
      name: product.name,
      category: product.category,
      price: product.price,
      originalPrice: product.originalPrice,
      discount: product.discount,
      thumbnail: product.thumbnail,
      rating: product.rating,
      score,
    }
  }

  private buildCacheKey(request: RecommendationRequest): string {
    const parts = [
      'recs',
      request.placement,
      request.userId || request.sessionId,
      request.seedItemId || 'none',
      request.category || 'all',
      request.limit || config.recommendations.resultLimit,
    ]
    return parts.join(':')
  }

  private generateRecommendationId(): string {
    return `rec_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`
  }

  private emptyResponse(placement: Placement, startTime: number): RecommendationResponse {
    return {
      placement,
      algorithm: 'hybrid',
      geminiUsed: false,
      items: [],
      metadata: {
        candidateCount: 0,
        latencyMs: Date.now() - startTime,
        cacheHit: false,
      },
      recommendationId: this.generateRecommendationId(),
    }
  }

  private async logRecommendation(
    userId: string | undefined,
    sessionId: string,
    response: RecommendationResponse,
    seedItemId?: string,
    category?: string,
    abTestGroup?: string
  ): Promise<void> {
    try {
      await RecommendationLog.create({
        userId: userId ? new mongoose.Types.ObjectId(userId) : undefined,
        sessionId,
        placement: response.placement,
        algorithm: response.algorithm,
        requestedContext: {
          seedItemId: seedItemId ? new mongoose.Types.ObjectId(seedItemId) : undefined,
          category,
          limit: response.items.length,
          abTestGroup,
        },
        itemIds: response.items.map(i => new mongoose.Types.ObjectId(i._id)),
        scores: response.items.map(i => i.score),
        geminiUsed: response.geminiUsed,
        explanation: response.explanation,
        metadata: {
          candidateCount: response.metadata.candidateCount,
          latencyMs: response.metadata.latencyMs,
          cacheHit: response.metadata.cacheHit,
          geminiLatencyMs: response.metadata.geminiLatencyMs,
          scoringMethod: response.algorithm,
          filters: [],
        },
      })
    } catch (error) {
      logger.error('Failed to log recommendation:', error)
    }
  }
}
