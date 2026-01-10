import { Response } from 'express'
import { z } from 'zod'
import { type AuthenticatedRequest } from '../middleware/index.js'
import { asyncHandler, BadRequestError } from '../middleware/errorHandler.js'
import { TrackingService, type TrackingEvent } from '../services/index.js'
import { CacheService, getRedisClient } from '../config/redis.js'

const eventSchema = z.object({
  type: z.enum([
    'view', 'click', 'add_to_cart', 'remove_from_cart', 'purchase',
    'view_time', 'search', 'wishlist_add', 'wishlist_remove', 'share', 'review'
  ]),
  itemId: z.string().optional(),
  itemIds: z.array(z.string()).optional(),
  category: z.string().optional(),
  ts: z.string().datetime().optional().transform(v => v ? new Date(v) : undefined),
  context: z.object({
    placement: z.enum([
      'home', 'pdp', 'plp', 'cart', 'checkout',
      'search_results', 'recommendations', 'email', 'external'
    ]).optional(),
    referrer: z.string().optional(),
    durationMs: z.number().min(0).optional(),
    searchQuery: z.string().optional(),
    quantity: z.number().min(1).optional(),
    price: z.number().min(0).optional(),
    position: z.number().min(0).optional(),
    recommendationId: z.string().optional(),
    algorithm: z.string().optional(),
  }).optional(),
})

const batchEventsSchema = z.object({
  events: z.array(eventSchema).min(1).max(100),
})

let trackingService: TrackingService | null = null

const getTrackingService = (): TrackingService => {
  if (!trackingService) {
    const redis = getRedisClient()
    const cacheService = new CacheService(redis)
    trackingService = new TrackingService(cacheService)
  }
  return trackingService
}

export const trackEvents = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { events } = batchEventsSchema.parse(req.body)
  const service = getTrackingService()

  const result = await service.trackEvents({
    userId: req.userId,
    sessionId: req.sessionId,
    deviceId: req.deviceId,
    events: events as TrackingEvent[],
  })

  res.status(202).json({
    success: true,
    data: {
      tracked: result.tracked,
      errors: result.errors,
    },
  })
})

export const trackSingleEvent = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const event = eventSchema.parse(req.body)
  const service = getTrackingService()

  const tracked = await service.trackSingleEvent(
    req.userId,
    req.sessionId,
    event as TrackingEvent
  )

  res.status(202).json({
    success: true,
    data: {
      eventId: tracked._id,
    },
  })
})

export const trackView = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { itemId, category, placement = 'pdp', referrer } = req.body

  if (!itemId) {
    throw new BadRequestError('Item ID is required')
  }

  const service = getTrackingService()

  await service.trackSingleEvent(req.userId, req.sessionId, {
    type: 'view',
    itemId,
    category,
    context: { placement, referrer },
  })

  res.status(202).json({
    success: true,
    message: 'View tracked',
  })
})

export const trackClick = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { itemId, category, placement, position, recommendationId } = req.body

  if (!itemId) {
    throw new BadRequestError('Item ID is required')
  }

  const service = getTrackingService()

  await service.trackSingleEvent(req.userId, req.sessionId, {
    type: 'click',
    itemId,
    category,
    context: { placement, position, recommendationId },
  })

  res.status(202).json({
    success: true,
    message: 'Click tracked',
  })
})

export const trackAddToCart = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { itemId, category, quantity = 1, price } = req.body

  if (!itemId) {
    throw new BadRequestError('Item ID is required')
  }

  const service = getTrackingService()

  await service.trackSingleEvent(req.userId, req.sessionId, {
    type: 'add_to_cart',
    itemId,
    category,
    context: { quantity, price },
  })

  res.status(202).json({
    success: true,
    message: 'Add to cart tracked',
  })
})

export const trackPurchase = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { itemIds, orderId, totalAmount } = req.body

  if (!itemIds || !Array.isArray(itemIds) || itemIds.length === 0) {
    throw new BadRequestError('Item IDs are required')
  }

  const service = getTrackingService()

  await service.trackSingleEvent(req.userId, req.sessionId, {
    type: 'purchase',
    itemIds,
    context: { 
      recommendationId: orderId,
      price: totalAmount,
    },
  })

  res.status(202).json({
    success: true,
    message: 'Purchase tracked',
  })
})

export const trackSearch = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { query, resultCount, category } = req.body

  if (!query) {
    throw new BadRequestError('Search query is required')
  }

  const service = getTrackingService()

  await service.trackSingleEvent(req.userId, req.sessionId, {
    type: 'search',
    category,
    context: { 
      searchQuery: query,
      position: resultCount,
    },
  })

  res.status(202).json({
    success: true,
    message: 'Search tracked',
  })
})

export const trackViewTime = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { itemId, durationMs, category } = req.body

  if (!itemId || typeof durationMs !== 'number') {
    throw new BadRequestError('Item ID and duration are required')
  }

  const service = getTrackingService()

  await service.trackSingleEvent(req.userId, req.sessionId, {
    type: 'view_time',
    itemId,
    category,
    context: { durationMs },
  })

  res.status(202).json({
    success: true,
    message: 'View time tracked',
  })
})

export const getUserEvents = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { limit = '50', types } = req.query

  const service = getTrackingService()

  const eventTypes = types 
    ? (types as string).split(',') as TrackingEvent['type'][]
    : undefined

  const events = await service.getRecentEvents(
    req.userId,
    req.sessionId,
    parseInt(limit as string),
    eventTypes
  )

  res.json({
    success: true,
    data: { events },
  })
})

export const getEventStats = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { since } = req.query

  const service = getTrackingService()

  const sinceDate = since 
    ? new Date(since as string)
    : new Date(Date.now() - 24 * 60 * 60 * 1000)

  const stats = await service.getEventStats(req.userId, req.sessionId, sinceDate)

  res.json({
    success: true,
    data: stats,
  })
})

export const getTrending = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { category, limit = '20' } = req.query

  const service = getTrackingService()

  const items = await service.getTrendingWithScores(
    category as string | undefined,
    parseInt(limit as string)
  )

  res.json({
    success: true,
    data: { items },
  })
})
