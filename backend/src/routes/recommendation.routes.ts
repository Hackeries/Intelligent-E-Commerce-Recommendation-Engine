import { Router } from 'express'
import { recommendationController } from '../controllers/index.js'
import { optionalAuth, recommendationRateLimiter, sessionMiddleware } from '../middleware/index.js'

const router = Router()

router.use(sessionMiddleware)

/**
 * @swagger
 * /recommendations:
 *   get:
 *     tags: [Recommendations]
 *     summary: Get personalized product recommendations
 *     description: |
 *       Retrieve AI-powered product recommendations based on user behavior, preferences, and context.
 *       Supports multiple algorithms including trending, collaborative filtering, content-based, hybrid, and Gemini AI re-ranking.
 *     parameters:
 *       - in: query
 *         name: placement
 *         required: true
 *         schema:
 *           type: string
 *           enum: [home, pdp, plp, cart, checkout, search_results, recommendations]
 *         description: Page placement context for recommendations
 *       - in: query
 *         name: seedItemId
 *         schema:
 *           type: string
 *         description: Product ID for similar item recommendations (used on PDP)
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Filter recommendations by category
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           minimum: 1
 *           maximum: 50
 *         description: Number of recommendations to return
 *       - in: query
 *         name: algorithm
 *         schema:
 *           type: string
 *           enum: [trending, collaborative, content_based, hybrid, gemini_rerank]
 *         description: Recommendation algorithm to use
 *       - in: query
 *         name: excludeItemIds
 *         schema:
 *           type: string
 *         description: Comma-separated list of item IDs to exclude from recommendations
 *       - in: query
 *         name: abTestGroup
 *         schema:
 *           type: string
 *         description: A/B test group identifier for algorithm experiments
 *     responses:
 *       200:
 *         description: Personalized recommendations
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/RecommendationResponse'
 *       400:
 *         description: Invalid parameters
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
router.get('/', recommendationRateLimiter, optionalAuth, recommendationController.getRecommendations)

/**
 * @swagger
 * /recommendations/home:
 *   get:
 *     tags: [Recommendations]
 *     summary: Get homepage recommendations
 *     description: Retrieve multiple recommendation sections for the homepage including trending, personalized, and new arrivals.
 *     responses:
 *       200:
 *         description: Homepage recommendation sections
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
 *                     trending:
 *                       $ref: '#/components/schemas/RecommendationResponse'
 *                     personalized:
 *                       $ref: '#/components/schemas/RecommendationResponse'
 *                     newArrivals:
 *                       $ref: '#/components/schemas/RecommendationResponse'
 *       429:
 *         description: Rate limit exceeded
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/home', recommendationRateLimiter, optionalAuth, recommendationController.getHomeRecommendations)

/**
 * @swagger
 * /recommendations/trending:
 *   get:
 *     tags: [Recommendations]
 *     summary: Get trending products
 *     description: Retrieve products that are currently trending based on recent user interactions and purchase patterns.
 *     parameters:
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Filter trending products by category
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           minimum: 1
 *           maximum: 50
 *         description: Number of trending products to return
 *     responses:
 *       200:
 *         description: List of trending products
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
 *                         $ref: '#/components/schemas/RecommendedItem'
 *                     algorithm:
 *                       type: string
 *                       example: trending
 */
router.get('/trending', optionalAuth, recommendationController.getTrendingProducts)

/**
 * @swagger
 * /recommendations/for-you:
 *   get:
 *     tags: [Recommendations]
 *     summary: Get personalized recommendations for the user
 *     description: Retrieve highly personalized product recommendations based on user's browsing history, purchase history, and preferences.
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           minimum: 1
 *           maximum: 50
 *         description: Number of recommendations to return
 *     responses:
 *       200:
 *         description: Personalized recommendations
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/RecommendationResponse'
 */
router.get('/for-you', optionalAuth, recommendationController.getPersonalizedForYou)

/**
 * @swagger
 * /recommendations/similar/{itemId}:
 *   get:
 *     tags: [Recommendations]
 *     summary: Get similar items to a product
 *     description: Find products similar to a given item based on category, attributes, user co-views, and content similarity.
 *     parameters:
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *         description: Product ID to find similar items for
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           minimum: 1
 *           maximum: 50
 *         description: Number of similar items to return
 *     responses:
 *       200:
 *         description: List of similar items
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
 *                     seedItem:
 *                       $ref: '#/components/schemas/Product'
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/RecommendedItem'
 *       404:
 *         description: Seed item not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/similar/:itemId', optionalAuth, recommendationController.getSimilarItems)

/**
 * @swagger
 * /recommendations/frequently-bought-together/{itemId}:
 *   get:
 *     tags: [Recommendations]
 *     summary: Get frequently bought together items
 *     description: Retrieve products that are commonly purchased together with the specified item, useful for upselling and cross-selling.
 *     parameters:
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *         description: Product ID to find complementary items for
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 5
 *           minimum: 1
 *           maximum: 20
 *         description: Number of items to return
 *     responses:
 *       200:
 *         description: List of frequently bought together items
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
 *                     seedItem:
 *                       $ref: '#/components/schemas/Product'
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/RecommendedItem'
 *                     bundleDiscount:
 *                       type: number
 *                       description: Suggested bundle discount percentage
 *       404:
 *         description: Item not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/frequently-bought-together/:itemId', optionalAuth, recommendationController.getFrequentlyBoughtTogether)

/**
 * @swagger
 * /recommendations/cart:
 *   post:
 *     tags: [Recommendations]
 *     summary: Get recommendations based on cart contents
 *     description: Analyze the current shopping cart and suggest complementary products, alternatives, or items to complete the purchase.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - cartItems
 *             properties:
 *               cartItems:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Array of product IDs in the cart
 *                 example: ["prod123", "prod456"]
 *               limit:
 *                 type: integer
 *                 default: 10
 *                 description: Number of recommendations to return
 *     responses:
 *       200:
 *         description: Cart-based recommendations
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/RecommendationResponse'
 *       400:
 *         description: Invalid cart items
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/cart', optionalAuth, recommendationController.getCartRecommendations)

/**
 * @swagger
 * /recommendations/click:
 *   post:
 *     tags: [Recommendations]
 *     summary: Record a click on a recommendation
 *     description: Track when a user clicks on a recommended product. Used for measuring recommendation effectiveness and improving algorithms.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - recommendationId
 *               - itemId
 *             properties:
 *               recommendationId:
 *                 type: string
 *                 description: Unique identifier for the recommendation set
 *               itemId:
 *                 type: string
 *                 description: Product ID that was clicked
 *               position:
 *                 type: integer
 *                 description: Position of the clicked item in the recommendation list
 *     responses:
 *       200:
 *         description: Click recorded successfully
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
 *                       example: Click recorded
 *       400:
 *         description: Invalid request body
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/click', optionalAuth, recommendationController.recordClick)

/**
 * @swagger
 * /recommendations/conversion:
 *   post:
 *     tags: [Recommendations]
 *     summary: Record a conversion from a recommendation
 *     description: Track when a user purchases a recommended product. Critical for measuring recommendation ROI and algorithm optimization.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - recommendationId
 *               - itemId
 *               - orderId
 *             properties:
 *               recommendationId:
 *                 type: string
 *                 description: Unique identifier for the recommendation set
 *               itemId:
 *                 type: string
 *                 description: Product ID that was purchased
 *               orderId:
 *                 type: string
 *                 description: Order ID for the purchase
 *               revenue:
 *                 type: number
 *                 description: Revenue generated from this conversion
 *     responses:
 *       200:
 *         description: Conversion recorded successfully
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
 *                       example: Conversion recorded
 *       400:
 *         description: Invalid request body
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/conversion', optionalAuth, recommendationController.recordConversion)

/**
 * @swagger
 * /recommendations/explain/{recommendationId}:
 *   get:
 *     tags: [Recommendations]
 *     summary: Get explanation for a recommendation
 *     description: Retrieve a human-readable explanation for why specific products were recommended, powered by Gemini AI.
 *     parameters:
 *       - in: path
 *         name: recommendationId
 *         required: true
 *         schema:
 *           type: string
 *         description: Unique identifier for the recommendation set
 *     responses:
 *       200:
 *         description: Recommendation explanation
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
 *                     recommendationId:
 *                       type: string
 *                     algorithm:
 *                       type: string
 *                     explanation:
 *                       type: string
 *                       example: These items were recommended based on your recent interest in electronics and similar users who purchased wireless headphones.
 *                     factors:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           factor:
 *                             type: string
 *                           weight:
 *                             type: number
 *       404:
 *         description: Recommendation not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/explain/:recommendationId', optionalAuth, recommendationController.getRecommendationExplanation)

export default router
