import { Router } from 'express'
import { analyticsController } from '../controllers/index.js'
import { authenticate, optionalAuth } from '../middleware/index.js'

const router = Router()

/**
 * @swagger
 * /admin/health:
 *   get:
 *     tags: [Admin]
 *     summary: Health check endpoint
 *     description: Check the health status of the API and its dependencies including database and cache connections.
 *     responses:
 *       200:
 *         description: System health status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     status:
 *                       type: string
 *                       enum: [healthy, degraded, unhealthy]
 *                       example: healthy
 *                     uptime:
 *                       type: number
 *                       description: Server uptime in seconds
 *                     timestamp:
 *                       type: string
 *                       format: date-time
 *                     services:
 *                       type: object
 *                       properties:
 *                         database:
 *                           type: string
 *                           enum: [connected, disconnected]
 *                         cache:
 *                           type: string
 *                           enum: [connected, disconnected, disabled]
 *                         gemini:
 *                           type: string
 *                           enum: [available, unavailable]
 */
router.get('/health', analyticsController.getHealth)

/**
 * @swagger
 * /admin/dashboard:
 *   get:
 *     tags: [Admin]
 *     summary: Get dashboard metrics
 *     description: Retrieve comprehensive dashboard metrics including overview statistics, recommendation performance, event volumes, and trending products.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Dashboard metrics
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     overview:
 *                       type: object
 *                       properties:
 *                         totalUsers:
 *                           type: integer
 *                         totalProducts:
 *                           type: integer
 *                         totalEvents:
 *                           type: integer
 *                         totalRecommendations:
 *                           type: integer
 *                     recommendations:
 *                       type: object
 *                       properties:
 *                         totalServed:
 *                           type: integer
 *                         clickThroughRate:
 *                           type: number
 *                         conversionRate:
 *                           type: number
 *                         avgLatencyMs:
 *                           type: number
 *                     events:
 *                       type: object
 *                       properties:
 *                         today:
 *                           type: integer
 *                         thisWeek:
 *                           type: integer
 *                         byType:
 *                           type: object
 *                           additionalProperties:
 *                             type: integer
 *                     trending:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/RecommendedItem'
 */
router.get('/dashboard', optionalAuth, analyticsController.getDashboard)

/**
 * @swagger
 * /admin/metrics/recommendations:
 *   get:
 *     tags: [Admin]
 *     summary: Get recommendation system metrics
 *     description: Retrieve detailed metrics about recommendation system performance including algorithm usage, latency, and effectiveness.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: since
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Start date for metrics period
 *     responses:
 *       200:
 *         description: Recommendation metrics
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalServed:
 *                       type: integer
 *                     byAlgorithm:
 *                       type: object
 *                       additionalProperties:
 *                         type: object
 *                         properties:
 *                           count:
 *                             type: integer
 *                           avgLatencyMs:
 *                             type: number
 *                           ctr:
 *                             type: number
 *                     byPlacement:
 *                       type: object
 *                       additionalProperties:
 *                         type: object
 *                         properties:
 *                           count:
 *                             type: integer
 *                           ctr:
 *                             type: number
 *                     geminiUsage:
 *                       type: object
 *                       properties:
 *                         totalCalls:
 *                           type: integer
 *                         avgLatencyMs:
 *                           type: number
 *                         successRate:
 *                           type: number
 */
router.get('/metrics/recommendations', optionalAuth, analyticsController.getRecommendationMetrics)

/**
 * @swagger
 * /admin/metrics/conversions:
 *   get:
 *     tags: [Admin]
 *     summary: Get conversion metrics
 *     description: Retrieve conversion funnel metrics from recommendations to purchases, segmented by placement and algorithm.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: placement
 *         schema:
 *           type: string
 *         description: Filter by page placement
 *       - in: query
 *         name: algorithm
 *         schema:
 *           type: string
 *         description: Filter by recommendation algorithm
 *       - in: query
 *         name: since
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Start date for metrics period
 *     responses:
 *       200:
 *         description: Conversion metrics
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     impressions:
 *                       type: integer
 *                     clicks:
 *                       type: integer
 *                     conversions:
 *                       type: integer
 *                     revenue:
 *                       type: number
 *                     clickThroughRate:
 *                       type: number
 *                     conversionRate:
 *                       type: number
 *                     revenuePerImpression:
 *                       type: number
 */
router.get('/metrics/conversions', optionalAuth, analyticsController.getConversionMetrics)

/**
 * @swagger
 * /admin/metrics/ab-tests:
 *   get:
 *     tags: [Admin]
 *     summary: Get A/B test results
 *     description: Retrieve results from ongoing and completed A/B tests comparing different recommendation algorithms.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: since
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Start date for test data
 *     responses:
 *       200:
 *         description: A/B test results
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     tests:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           testId:
 *                             type: string
 *                           name:
 *                             type: string
 *                           status:
 *                             type: string
 *                             enum: [running, completed, paused]
 *                           groups:
 *                             type: array
 *                             items:
 *                               type: object
 *                               properties:
 *                                 name:
 *                                   type: string
 *                                 algorithm:
 *                                   type: string
 *                                 sampleSize:
 *                                   type: integer
 *                                 ctr:
 *                                   type: number
 *                                 conversionRate:
 *                                   type: number
 *                           winner:
 *                             type: string
 *                           confidence:
 *                             type: number
 */
router.get('/metrics/ab-tests', optionalAuth, analyticsController.getABTestResults)

/**
 * @swagger
 * /admin/metrics/latency:
 *   get:
 *     tags: [Admin]
 *     summary: Get latency time series data
 *     description: Retrieve API response latency metrics over time for monitoring and optimization.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: since
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Start date for time series
 *       - in: query
 *         name: interval
 *         schema:
 *           type: integer
 *           default: 60
 *           minimum: 1
 *         description: Aggregation interval in minutes
 *     responses:
 *       200:
 *         description: Latency time series data
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     series:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           timestamp:
 *                             type: string
 *                             format: date-time
 *                           avgLatencyMs:
 *                             type: number
 *                           p50LatencyMs:
 *                             type: number
 *                           p95LatencyMs:
 *                             type: number
 *                           p99LatencyMs:
 *                             type: number
 *                           requestCount:
 *                             type: integer
 *                     summary:
 *                       type: object
 *                       properties:
 *                         avgLatencyMs:
 *                           type: number
 *                         maxLatencyMs:
 *                           type: number
 */
router.get('/metrics/latency', optionalAuth, analyticsController.getLatencyTimeSeries)

/**
 * @swagger
 * /admin/metrics/events:
 *   get:
 *     tags: [Admin]
 *     summary: Get event volume time series
 *     description: Retrieve event ingestion volume metrics over time for capacity planning and monitoring.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: since
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Start date for time series
 *       - in: query
 *         name: interval
 *         schema:
 *           type: integer
 *           default: 60
 *           minimum: 1
 *         description: Aggregation interval in minutes
 *     responses:
 *       200:
 *         description: Event volume time series data
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     series:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           timestamp:
 *                             type: string
 *                             format: date-time
 *                           total:
 *                             type: integer
 *                           byType:
 *                             type: object
 *                             additionalProperties:
 *                               type: integer
 *                     summary:
 *                       type: object
 *                       properties:
 *                         totalEvents:
 *                           type: integer
 *                         peakEventsPerMinute:
 *                           type: integer
 */
router.get('/metrics/events', optionalAuth, analyticsController.getEventVolumeTimeSeries)

/**
 * @swagger
 * /admin/metrics/algorithms:
 *   get:
 *     tags: [Admin]
 *     summary: Get algorithm performance metrics
 *     description: Compare performance of different recommendation algorithms including accuracy, diversity, and business impact.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: since
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Start date for metrics period
 *     responses:
 *       200:
 *         description: Algorithm performance comparison
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     algorithms:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           name:
 *                             type: string
 *                             example: hybrid
 *                           impressions:
 *                             type: integer
 *                           clicks:
 *                             type: integer
 *                           conversions:
 *                             type: integer
 *                           ctr:
 *                             type: number
 *                           conversionRate:
 *                             type: number
 *                           avgLatencyMs:
 *                             type: number
 *                           diversityScore:
 *                             type: number
 *                           coveragePercent:
 *                             type: number
 */
router.get('/metrics/algorithms', optionalAuth, analyticsController.getAlgorithmPerformance)

/**
 * @swagger
 * /admin/config:
 *   get:
 *     tags: [Admin]
 *     summary: Get system configuration
 *     description: Retrieve current system configuration settings including feature flags and algorithm parameters.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Current system configuration
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     version:
 *                       type: string
 *                     environment:
 *                       type: string
 *                       enum: [development, staging, production]
 *                     features:
 *                       type: object
 *                       properties:
 *                         geminiEnabled:
 *                           type: boolean
 *                         abTestingEnabled:
 *                           type: boolean
 *                         cacheEnabled:
 *                           type: boolean
 *                     algorithms:
 *                       type: object
 *                       properties:
 *                         default:
 *                           type: string
 *                         available:
 *                           type: array
 *                           items:
 *                             type: string
 *                     rateLimits:
 *                       type: object
 *                       additionalProperties:
 *                         type: object
 *                         properties:
 *                           requests:
 *                             type: integer
 *                           windowMs:
 *                             type: integer
 */
router.get('/config', optionalAuth, analyticsController.getSystemConfig)

/**
 * @swagger
 * /admin/stats:
 *   get:
 *     tags: [Admin]
 *     summary: Get API statistics
 *     description: Retrieve real-time API performance statistics including queries per second, latency percentiles, and cache hit rates.
 *     responses:
 *       200:
 *         description: API statistics
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     qps:
 *                       type: number
 *                       description: Queries per second
 *                     latency:
 *                       type: object
 *                       properties:
 *                         avg:
 *                           type: number
 *                         p50:
 *                           type: number
 *                         p95:
 *                           type: number
 *                         p99:
 *                           type: number
 *                     cache:
 *                       type: object
 *                       properties:
 *                         hitRate:
 *                           type: number
 *                         size:
 *                           type: integer
 *                     activeConnections:
 *                       type: integer
 *                     memoryUsage:
 *                       type: object
 *                       properties:
 *                         heapUsed:
 *                           type: integer
 *                         heapTotal:
 *                           type: integer
 *                         rss:
 *                           type: integer
 */
router.get('/stats', analyticsController.getApiStats)

export default router
