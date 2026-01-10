import { Router } from 'express'
import authRoutes from './auth.routes.js'
import productRoutes from './product.routes.js'
import recommendationRoutes from './recommendation.routes.js'
import trackingRoutes from './tracking.routes.js'
import analyticsRoutes from './analytics.routes.js'

const router = Router()

router.use('/auth', authRoutes)
router.use('/products', productRoutes)
router.use('/recommendations', recommendationRoutes)
router.use('/events', trackingRoutes)
router.use('/admin', analyticsRoutes)

export default router
