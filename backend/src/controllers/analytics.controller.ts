import { Response } from 'express'
import { type AuthenticatedRequest } from '../middleware/index.js'
import { asyncHandler } from '../middleware/errorHandler.js'
import { AnalyticsService } from '../services/index.js'
import { GeminiService } from '../services/gemini.service.js'
import { CacheService, getRedisClient } from '../config/redis.js'
import { config } from '../config/index.js'

let analyticsService: AnalyticsService | null = null
let geminiService: GeminiService | null = null

const getAnalyticsService = (): AnalyticsService => {
  if (!analyticsService) {
    const redis = getRedisClient()
    const cacheService = new CacheService(redis)
    analyticsService = new AnalyticsService(cacheService)
  }
  return analyticsService
}

const getGeminiService = (): GeminiService => {
  if (!geminiService) {
    const redis = getRedisClient()
    const cacheService = new CacheService(redis)
    geminiService = new GeminiService(cacheService)
  }
  return geminiService
}

export const getHealth = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const gemini = getGeminiService()

  res.json({
    success: true,
    data: {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      services: {
        api: 'up',
        database: 'up',
        cache: 'up',
        gemini: {
          available: gemini.isAvailable(),
          circuitState: gemini.getCircuitState(),
        },
      },
    },
  })
})

export const getDashboard = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const service = getAnalyticsService()
  const metrics = await service.getDashboardMetrics()

  res.json({
    success: true,
    data: metrics,
  })
})

export const getRecommendationMetrics = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { since } = req.query
  const service = getAnalyticsService()

  const sinceDate = since 
    ? new Date(since as string)
    : new Date(Date.now() - 24 * 60 * 60 * 1000)

  const metrics = await service.getRecommendationMetrics(sinceDate)

  res.json({
    success: true,
    data: metrics,
  })
})

export const getConversionMetrics = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { placement, algorithm, since } = req.query
  const service = getAnalyticsService()

  const sinceDate = since 
    ? new Date(since as string)
    : new Date(Date.now() - 24 * 60 * 60 * 1000)

  const metrics = await service.getConversionMetrics(
    placement as string | undefined,
    algorithm as string | undefined,
    sinceDate
  )

  res.json({
    success: true,
    data: metrics,
  })
})

export const getABTestResults = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { since } = req.query
  const service = getAnalyticsService()

  const sinceDate = since 
    ? new Date(since as string)
    : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const results = await service.getABTestResults(sinceDate)

  res.json({
    success: true,
    data: { tests: results },
  })
})

export const getLatencyTimeSeries = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { since, interval = '60' } = req.query
  const service = getAnalyticsService()

  const sinceDate = since 
    ? new Date(since as string)
    : new Date(Date.now() - 24 * 60 * 60 * 1000)

  const data = await service.getRecommendationLatencyTimeSeries(
    sinceDate,
    parseInt(interval as string)
  )

  res.json({
    success: true,
    data: { timeSeries: data },
  })
})

export const getEventVolumeTimeSeries = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { since, interval = '60' } = req.query
  const service = getAnalyticsService()

  const sinceDate = since 
    ? new Date(since as string)
    : new Date(Date.now() - 24 * 60 * 60 * 1000)

  const data = await service.getEventVolumeTimeSeries(
    sinceDate,
    parseInt(interval as string)
  )

  res.json({
    success: true,
    data: { timeSeries: data },
  })
})

export const getSystemConfig = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  res.json({
    success: true,
    data: {
      features: {
        geminiRerank: config.features.geminiRerank,
        explanations: config.features.explanations,
        abTesting: config.features.abTesting,
      },
      recommendations: {
        cacheTtlSeconds: config.recommendations.cacheTtlSeconds,
        candidateLimit: config.recommendations.candidateLimit,
        resultLimit: config.recommendations.resultLimit,
      },
      rateLimit: {
        windowMs: config.rateLimit.windowMs,
        maxRequests: config.rateLimit.maxRequests,
      },
    },
  })
})

export const getAlgorithmPerformance = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { since } = req.query
  const service = getAnalyticsService()

  const sinceDate = since 
    ? new Date(since as string)
    : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const recMetrics = await service.getRecommendationMetrics(sinceDate)

  const algorithms = Object.entries(recMetrics.algorithmDistribution).map(([algo, count]) => ({
    algorithm: algo,
    requests: count,
    percentage: recMetrics.totalRequests > 0 
      ? ((count / recMetrics.totalRequests) * 100).toFixed(2)
      : '0',
  }))

  res.json({
    success: true,
    data: {
      algorithms,
      geminiUsageRate: (recMetrics.geminiUsageRate * 100).toFixed(2) + '%',
      cacheHitRate: (recMetrics.cacheHitRate * 100).toFixed(2) + '%',
      averageLatencyMs: recMetrics.averageLatencyMs,
      p95LatencyMs: recMetrics.p95LatencyMs,
    },
  })
})

export const getApiStats = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const service = getAnalyticsService()
  const dashboard = await service.getDashboardMetrics()

  res.json({
    success: true,
    data: {
      recommendations: {
        qps: Math.round(dashboard.recommendations.totalRequests / (24 * 60 * 60)),
        avgLatencyMs: dashboard.recommendations.averageLatencyMs,
        p95LatencyMs: dashboard.recommendations.p95LatencyMs,
        cacheHitRate: (dashboard.recommendations.cacheHitRate * 100).toFixed(2) + '%',
        geminiCallRate: (dashboard.recommendations.geminiUsageRate * 100).toFixed(2) + '%',
      },
      events: {
        eventsPerMinute: dashboard.events.eventsPerMinute,
        totalEvents24h: dashboard.events.totalEvents24h,
      },
    },
  })
})
