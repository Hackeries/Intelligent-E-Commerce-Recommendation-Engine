import mongoose from 'mongoose'
import { 
  Event, 
  RecommendationLog, 
  Product,
  Order,
  User,
} from '../models/index.js'
import { CacheService } from '../config/redis.js'
import { logger } from '../utils/logger.js'

export interface RecommendationMetrics {
  totalRequests: number
  averageLatencyMs: number
  p95LatencyMs: number
  cacheHitRate: number
  geminiUsageRate: number
  geminiSuccessRate: number
  avgItemsReturned: number
  algorithmDistribution: Record<string, number>
}

export interface ConversionMetrics {
  impressions: number
  clicks: number
  conversions: number
  ctr: number
  conversionRate: number
  revenueAttributed: number
}

export interface ABTestResults {
  testGroup: string
  metrics: ConversionMetrics
  sampleSize: number
  confidence: number
}

export interface DashboardMetrics {
  overview: {
    totalUsers: number
    activeUsers24h: number
    totalProducts: number
    totalOrders: number
    totalRevenue: number
  }
  recommendations: RecommendationMetrics
  events: {
    totalEvents24h: number
    eventsPerMinute: number
    topEventTypes: Array<{ type: string; count: number }>
  }
  trending: {
    products: Array<{ id: string; name: string; score: number }>
    categories: Array<{ category: string; views: number }>
  }
}

export interface TimeSeriesData {
  timestamp: Date
  value: number
}

export class AnalyticsService {
  private cache: CacheService | null

  constructor(cacheService?: CacheService) {
    this.cache = cacheService || null
  }

  async getRecommendationMetrics(
    since: Date = new Date(Date.now() - 24 * 60 * 60 * 1000)
  ): Promise<RecommendationMetrics> {
    const cacheKey = `analytics:rec_metrics:${since.toISOString().split('T')[0]}`
    
    if (this.cache) {
      const cached = await this.cache.get<RecommendationMetrics>(cacheKey)
      if (cached) return cached
    }

    const pipeline = [
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          avgLatency: { $avg: '$metadata.latencyMs' },
          latencies: { $push: '$metadata.latencyMs' },
          cacheHits: { $sum: { $cond: ['$metadata.cacheHit', 1, 0] } },
          geminiUsed: { $sum: { $cond: ['$geminiUsed', 1, 0] } },
          totalItems: { $sum: { $size: '$itemIds' } },
        },
      },
    ]

    const results = await RecommendationLog.aggregate(pipeline)
    
    const algorithmPipeline = [
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$algorithm', count: { $sum: 1 } } },
    ]

    const algorithmResults = await RecommendationLog.aggregate(algorithmPipeline)

    const stats = results[0] || {
      totalRequests: 0,
      avgLatency: 0,
      latencies: [],
      cacheHits: 0,
      geminiUsed: 0,
      totalItems: 0,
    }

    const sortedLatencies = (stats.latencies as number[]).sort((a, b) => a - b)
    const p95Index = Math.floor(sortedLatencies.length * 0.95)

    const algorithmDistribution: Record<string, number> = {}
    for (const result of algorithmResults) {
      algorithmDistribution[result._id] = result.count
    }

    const metrics: RecommendationMetrics = {
      totalRequests: stats.totalRequests,
      averageLatencyMs: Math.round(stats.avgLatency),
      p95LatencyMs: sortedLatencies[p95Index] || 0,
      cacheHitRate: stats.totalRequests > 0 ? stats.cacheHits / stats.totalRequests : 0,
      geminiUsageRate: stats.totalRequests > 0 ? stats.geminiUsed / stats.totalRequests : 0,
      geminiSuccessRate: stats.geminiUsed > 0 ? 1 : 0,
      avgItemsReturned: stats.totalRequests > 0 ? stats.totalItems / stats.totalRequests : 0,
      algorithmDistribution,
    }

    if (this.cache) {
      await this.cache.set(cacheKey, metrics, 300)
    }

    return metrics
  }

  async getConversionMetrics(
    placement?: string,
    algorithm?: string,
    since: Date = new Date(Date.now() - 24 * 60 * 60 * 1000)
  ): Promise<ConversionMetrics> {
    const match: Record<string, unknown> = { createdAt: { $gte: since } }
    if (placement) match.placement = placement
    if (algorithm) match.algorithm = algorithm

    const pipeline = [
      { $match: match },
      {
        $group: {
          _id: null,
          impressions: { $sum: '$impressions' },
          clicks: { $sum: '$clicks' },
          conversions: { $sum: '$conversions' },
        },
      },
    ]

    const results = await RecommendationLog.aggregate(pipeline)
    const stats = results[0] || { impressions: 0, clicks: 0, conversions: 0 }

    return {
      impressions: stats.impressions,
      clicks: stats.clicks,
      conversions: stats.conversions,
      ctr: stats.impressions > 0 ? stats.clicks / stats.impressions : 0,
      conversionRate: stats.impressions > 0 ? stats.conversions / stats.impressions : 0,
      revenueAttributed: 0,
    }
  }

  async getABTestResults(
    since: Date = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  ): Promise<ABTestResults[]> {
    const pipeline = [
      { 
        $match: { 
          createdAt: { $gte: since },
          'requestedContext.abTestGroup': { $exists: true, $ne: null },
        } 
      },
      {
        $group: {
          _id: '$requestedContext.abTestGroup',
          impressions: { $sum: '$impressions' },
          clicks: { $sum: '$clicks' },
          conversions: { $sum: '$conversions' },
          sampleSize: { $sum: 1 },
        },
      },
      { $sort: { sampleSize: -1 } },
    ]

    const results = await RecommendationLog.aggregate(pipeline)

    return results.map(result => ({
      testGroup: result._id,
      metrics: {
        impressions: result.impressions,
        clicks: result.clicks,
        conversions: result.conversions,
        ctr: result.impressions > 0 ? result.clicks / result.impressions : 0,
        conversionRate: result.impressions > 0 ? result.conversions / result.impressions : 0,
        revenueAttributed: 0,
      },
      sampleSize: result.sampleSize,
      confidence: this.calculateConfidence(result.sampleSize, result.conversions),
    }))
  }

  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const cacheKey = 'analytics:dashboard'
    
    if (this.cache) {
      const cached = await this.cache.get<DashboardMetrics>(cacheKey)
      if (cached) return cached
    }

    const now = new Date()
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    const oneMinuteAgo = new Date(now.getTime() - 60 * 1000)

    const [
      totalUsers,
      activeUsers,
      totalProducts,
      ordersAgg,
      recMetrics,
      eventsToday,
      eventsLastMinute,
      topEventTypes,
      trendingProducts,
      trendingCategories,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ lastActiveAt: { $gte: yesterday } }),
      Product.countDocuments({ isActive: true }),
      Order.aggregate([
        { $match: { createdAt: { $gte: yesterday } } },
        { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$total' } } },
      ]),
      this.getRecommendationMetrics(yesterday),
      Event.countDocuments({ ts: { $gte: yesterday } }),
      Event.countDocuments({ ts: { $gte: oneMinuteAgo } }),
      Event.aggregate([
        { $match: { ts: { $gte: yesterday } } },
        { $group: { _id: '$type', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
      this.getTrendingProductsWithNames(10),
      this.getTrendingCategories(10),
    ])

    const orderStats = ordersAgg[0] || { count: 0, revenue: 0 }

    const metrics: DashboardMetrics = {
      overview: {
        totalUsers,
        activeUsers24h: activeUsers,
        totalProducts,
        totalOrders: orderStats.count,
        totalRevenue: orderStats.revenue,
      },
      recommendations: recMetrics,
      events: {
        totalEvents24h: eventsToday,
        eventsPerMinute: eventsLastMinute,
        topEventTypes: topEventTypes.map(e => ({ type: e._id, count: e.count })),
      },
      trending: {
        products: trendingProducts,
        categories: trendingCategories,
      },
    }

    if (this.cache) {
      await this.cache.set(cacheKey, metrics, 60)
    }

    return metrics
  }

  async getRecommendationLatencyTimeSeries(
    since: Date = new Date(Date.now() - 24 * 60 * 60 * 1000),
    intervalMinutes = 60
  ): Promise<TimeSeriesData[]> {
    const pipeline = [
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            $toDate: {
              $subtract: [
                { $toLong: '$createdAt' },
                { $mod: [{ $toLong: '$createdAt' }, intervalMinutes * 60 * 1000] },
              ],
            },
          },
          avgLatency: { $avg: '$metadata.latencyMs' },
        },
      },
      { $sort: { _id: 1 } },
    ]

    const results = await RecommendationLog.aggregate(pipeline)

    return results.map(r => ({
      timestamp: r._id,
      value: Math.round(r.avgLatency),
    }))
  }

  async getEventVolumeTimeSeries(
    since: Date = new Date(Date.now() - 24 * 60 * 60 * 1000),
    intervalMinutes = 60
  ): Promise<TimeSeriesData[]> {
    const pipeline = [
      { $match: { ts: { $gte: since } } },
      {
        $group: {
          _id: {
            $toDate: {
              $subtract: [
                { $toLong: '$ts' },
                { $mod: [{ $toLong: '$ts' }, intervalMinutes * 60 * 1000] },
              ],
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]

    const results = await Event.aggregate(pipeline)

    return results.map(r => ({
      timestamp: r._id,
      value: r.count,
    }))
  }

  async recordRecommendationClick(
    recommendationId: string,
    itemId: string
  ): Promise<void> {
    try {
      await RecommendationLog.updateOne(
        { recommendationId },
        { 
          $inc: { clicks: 1 },
          $set: { ctr: { $divide: [{ $add: ['$clicks', 1] }, '$impressions'] } },
        }
      )
      logger.debug(`Recorded click for recommendation ${recommendationId}, item ${itemId}`)
    } catch (error) {
      logger.error('Failed to record recommendation click:', error)
    }
  }

  async recordRecommendationConversion(
    recommendationId: string,
    itemId: string,
    orderId: string
  ): Promise<void> {
    try {
      await RecommendationLog.updateOne(
        { recommendationId },
        { $inc: { conversions: 1 } }
      )
      logger.debug(`Recorded conversion for recommendation ${recommendationId}, item ${itemId}, order ${orderId}`)
    } catch (error) {
      logger.error('Failed to record recommendation conversion:', error)
    }
  }

  private async getTrendingProductsWithNames(
    limit: number
  ): Promise<Array<{ id: string; name: string; score: number }>> {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)

    const pipeline = [
      { 
        $match: { 
          ts: { $gte: yesterday },
          type: { $in: ['view', 'click', 'add_to_cart', 'purchase'] },
          itemId: { $exists: true },
        } 
      },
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
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product',
        },
      },
      { $unwind: '$product' },
      {
        $project: {
          id: { $toString: '$_id' },
          name: '$product.name',
          score: 1,
        },
      },
    ]

    return Event.aggregate(pipeline)
  }

  private async getTrendingCategories(
    limit: number
  ): Promise<Array<{ category: string; views: number }>> {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)

    const pipeline = [
      { 
        $match: { 
          ts: { $gte: yesterday },
          type: 'view',
          category: { $exists: true, $ne: null },
        } 
      },
      {
        $group: {
          _id: '$category',
          views: { $sum: 1 },
        },
      },
      { $sort: { views: -1 } },
      { $limit: limit },
      {
        $project: {
          category: '$_id',
          views: 1,
          _id: 0,
        },
      },
    ]

    return Event.aggregate(pipeline)
  }

  private calculateConfidence(sampleSize: number, conversions: number): number {
    if (sampleSize < 100) return 0
    if (sampleSize < 1000) return 0.8
    if (sampleSize < 10000) return 0.9
    return 0.95
  }
}
