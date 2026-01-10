import { Router } from 'express'
import { trackingController } from '../controllers/index.js'
import { optionalAuth, eventRateLimiter, sessionMiddleware } from '../middleware/index.js'

const router = Router()

router.use(sessionMiddleware)

/**
 * @swagger
 * /events:
 *   post:
 *     tags: [Tracking]
 *     summary: Track batch of user behavior events
 *     description: |
 *       Submit multiple user behavior events in a single request for efficient tracking.
 *       Events are processed asynchronously and used for personalization and analytics.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - events
 *             properties:
 *               events:
 *                 type: array
 *                 items:
 *                   $ref: '#/components/schemas/Event'
 *                 minItems: 1
 *                 maxItems: 100
 *                 description: Array of events to track
 *     responses:
 *       202:
 *         description: Events accepted for processing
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
 *                     accepted:
 *                       type: integer
 *                       description: Number of events accepted
 *                     message:
 *                       type: string
 *                       example: Events queued for processing
 *       400:
 *         description: Invalid event data
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/', eventRateLimiter, optionalAuth, trackingController.trackEvents)

/**
 * @swagger
 * /events/single:
 *   post:
 *     tags: [Tracking]
 *     summary: Track a single event
 *     description: Track a single user behavior event. Useful for real-time tracking of individual interactions.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Event'
 *     responses:
 *       202:
 *         description: Event accepted for processing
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
 *                     eventId:
 *                       type: string
 *                     message:
 *                       type: string
 *                       example: Event recorded
 *       400:
 *         description: Invalid event data
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/single', eventRateLimiter, optionalAuth, trackingController.trackSingleEvent)

/**
 * @swagger
 * /events/view:
 *   post:
 *     tags: [Tracking]
 *     summary: Track product view
 *     description: Record when a user views a product detail page. Essential for building user interest profiles.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - itemId
 *             properties:
 *               itemId:
 *                 type: string
 *                 description: Product ID being viewed
 *               category:
 *                 type: string
 *                 description: Product category
 *               placement:
 *                 type: string
 *                 description: Page placement where the view originated
 *                 example: search_results
 *               referrer:
 *                 type: string
 *                 description: Referrer URL or source
 *     responses:
 *       202:
 *         description: View event tracked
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
 *                     message:
 *                       type: string
 *                       example: View tracked
 *       400:
 *         description: Invalid request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/view', eventRateLimiter, optionalAuth, trackingController.trackView)

/**
 * @swagger
 * /events/click:
 *   post:
 *     tags: [Tracking]
 *     summary: Track product click
 *     description: Record when a user clicks on a product from a listing or recommendation. Tracks click-through behavior.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - itemId
 *             properties:
 *               itemId:
 *                 type: string
 *                 description: Product ID clicked
 *               placement:
 *                 type: string
 *                 description: Page placement where the click occurred
 *                 example: recommendations
 *               position:
 *                 type: integer
 *                 description: Position in the list where the item was displayed
 *                 minimum: 0
 *               recommendationId:
 *                 type: string
 *                 description: Associated recommendation ID if clicked from recommendations
 *     responses:
 *       202:
 *         description: Click event tracked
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
 *                     message:
 *                       type: string
 *                       example: Click tracked
 *       400:
 *         description: Invalid request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/click', eventRateLimiter, optionalAuth, trackingController.trackClick)

/**
 * @swagger
 * /events/add-to-cart:
 *   post:
 *     tags: [Tracking]
 *     summary: Track add to cart
 *     description: Record when a user adds a product to their shopping cart. Strong signal of purchase intent.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - itemId
 *             properties:
 *               itemId:
 *                 type: string
 *                 description: Product ID added to cart
 *               quantity:
 *                 type: integer
 *                 default: 1
 *                 minimum: 1
 *                 description: Quantity added
 *               price:
 *                 type: number
 *                 description: Price at time of adding to cart
 *     responses:
 *       202:
 *         description: Add to cart event tracked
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
 *                     message:
 *                       type: string
 *                       example: Add to cart tracked
 *       400:
 *         description: Invalid request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/add-to-cart', eventRateLimiter, optionalAuth, trackingController.trackAddToCart)

/**
 * @swagger
 * /events/purchase:
 *   post:
 *     tags: [Tracking]
 *     summary: Track purchase
 *     description: Record a completed purchase. The strongest signal for training recommendation algorithms.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - itemIds
 *             properties:
 *               itemIds:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Array of purchased product IDs
 *               orderId:
 *                 type: string
 *                 description: Unique order identifier
 *               totalAmount:
 *                 type: number
 *                 description: Total order amount
 *     responses:
 *       202:
 *         description: Purchase event tracked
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
 *                     message:
 *                       type: string
 *                       example: Purchase tracked
 *       400:
 *         description: Invalid request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/purchase', eventRateLimiter, optionalAuth, trackingController.trackPurchase)

/**
 * @swagger
 * /events/search:
 *   post:
 *     tags: [Tracking]
 *     summary: Track search
 *     description: Record user search queries. Used to understand user intent and improve search-based recommendations.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - query
 *             properties:
 *               query:
 *                 type: string
 *                 description: Search query string
 *               resultCount:
 *                 type: integer
 *                 description: Number of results returned
 *               category:
 *                 type: string
 *                 description: Category filter applied to search
 *     responses:
 *       202:
 *         description: Search event tracked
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
 *                     message:
 *                       type: string
 *                       example: Search tracked
 *       400:
 *         description: Invalid request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/search', eventRateLimiter, optionalAuth, trackingController.trackSearch)

/**
 * @swagger
 * /events/view-time:
 *   post:
 *     tags: [Tracking]
 *     summary: Track time spent viewing a product
 *     description: Record engagement duration on product pages. Longer view times indicate higher interest.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - itemId
 *               - durationMs
 *             properties:
 *               itemId:
 *                 type: string
 *                 description: Product ID viewed
 *               durationMs:
 *                 type: integer
 *                 description: Time spent viewing in milliseconds
 *                 minimum: 0
 *     responses:
 *       202:
 *         description: View time tracked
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
 *                     message:
 *                       type: string
 *                       example: View time tracked
 *       400:
 *         description: Invalid request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/view-time', eventRateLimiter, optionalAuth, trackingController.trackViewTime)

/**
 * @swagger
 * /events/user:
 *   get:
 *     tags: [Tracking]
 *     summary: Get recent events for current user/session
 *     description: Retrieve the user's or session's recent behavior events. Useful for debugging and transparency.
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 50
 *           minimum: 1
 *           maximum: 200
 *         description: Maximum number of events to return
 *       - in: query
 *         name: types
 *         schema:
 *           type: string
 *         description: Comma-separated event types to filter (e.g., "view,click,purchase")
 *     responses:
 *       200:
 *         description: List of user events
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
 *                     events:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Event'
 *                     total:
 *                       type: integer
 */
router.get('/user', optionalAuth, trackingController.getUserEvents)

/**
 * @swagger
 * /events/stats:
 *   get:
 *     tags: [Tracking]
 *     summary: Get event statistics for current user/session
 *     description: Retrieve aggregated statistics about user behavior including event counts by type.
 *     parameters:
 *       - in: query
 *         name: since
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Filter events since this timestamp
 *     responses:
 *       200:
 *         description: Event statistics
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
 *                     totalEvents:
 *                       type: integer
 *                     eventsByType:
 *                       type: object
 *                       additionalProperties:
 *                         type: integer
 *                     recentCategories:
 *                       type: array
 *                       items:
 *                         type: string
 *                     lastActivity:
 *                       type: string
 *                       format: date-time
 */
router.get('/stats', optionalAuth, trackingController.getEventStats)

/**
 * @swagger
 * /events/trending:
 *   get:
 *     tags: [Tracking]
 *     summary: Get trending items
 *     description: Retrieve currently trending items based on recent user interactions across the platform.
 *     parameters:
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Filter trending items by category
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *           minimum: 1
 *           maximum: 100
 *         description: Maximum number of trending items to return
 *     responses:
 *       200:
 *         description: Trending items with engagement scores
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
 *                     items:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           itemId:
 *                             type: string
 *                           score:
 *                             type: number
 *                           viewCount:
 *                             type: integer
 *                           clickCount:
 *                             type: integer
 *                           purchaseCount:
 *                             type: integer
 *                     period:
 *                       type: string
 *                       example: 24h
 */
router.get('/trending', trackingController.getTrending)

export default router
