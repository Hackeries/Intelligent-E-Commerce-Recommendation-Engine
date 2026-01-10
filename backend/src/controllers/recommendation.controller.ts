import { Response } from 'express'
import { z } from 'zod'
import { type AuthenticatedRequest } from '../middleware/index.js'
import { asyncHandler, BadRequestError } from '../middleware/errorHandler.js'
import { 
  RecommendationService, 
  TrackingService, 
  GeminiService,
  AnalyticsService,
} from '../services/index.js'
import { CacheService, getRedisClient } from '../config/redis.js'
import type { Placement, Algorithm } from '../models/index.js'

const getRecommendationsSchema = z.object({
  placement: z.enum([
    'home', 'pdp', 'plp', 'cart', 'checkout', 
    'search_results', 'recommendations', 'email', 'external'
  ]).default('home'),
  seedItemId: z.string().optional(),
  category: z.string().optional(),
  limit: z.string().transform(Number).default('10'),
  algorithm: z.enum([
    'trending', 'collaborative', 'content_based', 'hybrid',
    'gemini_rerank', 'personalized', 'similar_items', 'frequently_bought_together'
  ]).optional(),
  excludeItemIds: z.string().optional(),
  abTestGroup: z.string().optional(),
})

let recommendationService: RecommendationService | null = null
let analyticsService: AnalyticsService | null = null

const getRecommendationService = (): RecommendationService => {
  if (!recommendationService) {
    const redis = getRedisClient()
    const cacheService = new CacheService(redis)
    const geminiService = new GeminiService(cacheService)
    const trackingService = new TrackingService(cacheService)
    recommendationService = new RecommendationService(geminiService, trackingService, cacheService)
  }
  return recommendationService
}

const getAnalyticsService = (): AnalyticsService => {
  if (!analyticsService) {
    const redis = getRedisClient()
    const cacheService = new CacheService(redis)
    analyticsService = new AnalyticsService(cacheService)
  }
  return analyticsService
}

export const getRecommendations = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const params = getRecommendationsSchema.parse(req.query)
  const service = getRecommendationService()

  const excludeItemIds = params.excludeItemIds 
    ? params.excludeItemIds.split(',').filter(Boolean)
    : []

  const response = await service.getRecommendations({
    userId: req.userId,
    sessionId: req.sessionId,
    placement: params.placement as Placement,
    seedItemId: params.seedItemId,
    category: params.category,
    limit: params.limit,
    algorithm: params.algorithm as Algorithm | undefined,
    excludeItemIds,
    abTestGroup: params.abTestGroup,
  })

  res.json({
    success: true,
    data: response,
  })
})

export const getSimilarItems = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { itemId } = req.params
  const { limit = '10' } = req.query

  if (!itemId) {
    throw new BadRequestError('Item ID is required')
  }

  const service = getRecommendationService()
  const items = await service.getSimilarItems(itemId, parseInt(limit as string))

  res.json({
    success: true,
    data: { items },
  })
})

export const getFrequentlyBoughtTogether = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { itemId } = req.params
  const { limit = '5' } = req.query

  if (!itemId) {
    throw new BadRequestError('Item ID is required')
  }

  const service = getRecommendationService()
  const items = await service.getFrequentlyBoughtTogether(itemId, parseInt(limit as string))

  res.json({
    success: true,
    data: { items },
  })
})

export const getTrendingProducts = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { category, limit = '10' } = req.query

  const service = getRecommendationService()
  const items = await service.getTrendingProducts(
    category as string | undefined,
    parseInt(limit as string)
  )

  res.json({
    success: true,
    data: { items },
  })
})

export const getPersonalizedForYou = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { limit = '10' } = req.query

  if (!req.userId) {
    const service = getRecommendationService()
    const items = await service.getTrendingProducts(undefined, parseInt(limit as string))
    
    return res.json({
      success: true,
      data: { 
        items,
        personalized: false,
        message: 'Sign in for personalized recommendations',
      },
    })
  }

  const service = getRecommendationService()
  const items = await service.getPersonalizedForYou(req.userId, parseInt(limit as string))

  res.json({
    success: true,
    data: { 
      items,
      personalized: true,
    },
  })
})

export const getHomeRecommendations = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const service = getRecommendationService()

  const [trending, personalized, newArrivals] = await Promise.all([
    service.getTrendingProducts(undefined, 10),
    req.userId 
      ? service.getPersonalizedForYou(req.userId, 10)
      : service.getTrendingProducts(undefined, 10),
    service.getRecommendations({
      userId: req.userId,
      sessionId: req.sessionId,
      placement: 'home',
      limit: 10,
    }),
  ])

  res.json({
    success: true,
    data: {
      trending,
      personalized: {
        items: personalized,
        isPersonalized: !!req.userId,
      },
      forYou: newArrivals,
    },
  })
})

export const getCartRecommendations = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { cartItems } = req.body

  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw new BadRequestError('Cart items are required')
  }

  const service = getRecommendationService()

  const allRecommendations = await Promise.all(
    cartItems.slice(0, 3).map((itemId: string) => 
      service.getFrequentlyBoughtTogether(itemId, 3)
    )
  )

  const seen = new Set(cartItems)
  const uniqueItems = allRecommendations
    .flat()
    .filter(item => {
      if (seen.has(item._id)) return false
      seen.add(item._id)
      return true
    })
    .slice(0, 6)

  res.json({
    success: true,
    data: { items: uniqueItems },
  })
})

export const recordClick = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { recommendationId, itemId } = req.body

  if (!recommendationId || !itemId) {
    throw new BadRequestError('Recommendation ID and Item ID are required')
  }

  const analytics = getAnalyticsService()
  await analytics.recordRecommendationClick(recommendationId, itemId)

  res.json({
    success: true,
    message: 'Click recorded',
  })
})

export const recordConversion = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { recommendationId, itemId, orderId } = req.body

  if (!recommendationId || !itemId || !orderId) {
    throw new BadRequestError('Recommendation ID, Item ID, and Order ID are required')
  }

  const analytics = getAnalyticsService()
  await analytics.recordRecommendationConversion(recommendationId, itemId, orderId)

  res.json({
    success: true,
    message: 'Conversion recorded',
  })
})

export const getRecommendationExplanation = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { recommendationId } = req.params

  res.json({
    success: true,
    data: {
      recommendationId,
      explanation: 'Based on your browsing history and purchase patterns, we selected items that match your preferences.',
      factors: [
        { factor: 'Category Affinity', weight: 0.35, description: 'Products in categories you frequently browse' },
        { factor: 'Price Preference', weight: 0.20, description: 'Products within your typical price range' },
        { factor: 'Brand Preference', weight: 0.15, description: 'Brands you have purchased before' },
        { factor: 'Trending Score', weight: 0.15, description: 'Currently popular products' },
        { factor: 'Rating', weight: 0.15, description: 'Highly rated products' },
      ],
    },
  })
})
