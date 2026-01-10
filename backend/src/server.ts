import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import morgan from 'morgan'
import swaggerUi from 'swagger-ui-express'

import { config } from './config/index.js'
import { connectDatabase } from './config/database.js'
import { connectRedis } from './config/redis.js'
import { swaggerSpec } from './config/swagger.js'
import routes from './routes/index.js'
import { 
  errorHandler, 
  notFoundHandler,
  globalRateLimiter,
  sessionMiddleware,
} from './middleware/index.js'
import { logger } from './utils/logger.js'

const app = express()

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'],
    },
  },
}))

app.use(cors({
  origin: config.cors.origin.split(','),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Session-Id', 'X-Device-Id'],
}))

app.use(compression())

app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

app.use(cookieParser())

if (config.isDevelopment) {
  app.use(morgan('dev'))
} else {
  app.use(morgan('combined'))
}

app.use(globalRateLimiter)

app.use(sessionMiddleware as express.RequestHandler)

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'E-Commerce Recommendation API',
}))

app.get('/api-docs.json', (_req, res) => {
  res.json(swaggerSpec)
})

app.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      environment: config.env,
    },
  })
})

app.use(`/api/${config.apiVersion}`, routes)

app.use(notFoundHandler)
app.use(errorHandler)

const startServer = async () => {
  try {
    await connectDatabase()
    logger.info('Database connected')

    try {
      await connectRedis()
      logger.info('Redis connected')
    } catch (error) {
      logger.warn('Redis connection failed, continuing without Redis:', error)
    }

    app.listen(config.port, () => {
      logger.info(`
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║   🚀 Intelligent E-Commerce Recommendation Engine           ║
║                                                              ║
║   Server running on port ${config.port}                            ║
║   Environment: ${config.env.padEnd(43)}║
║                                                              ║
║   📚 API Docs: http://localhost:${config.port}/api-docs              ║
║   🔗 API Base: http://localhost:${config.port}/api/${config.apiVersion}                ║
║   ❤️  Health:   http://localhost:${config.port}/health                ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
      `)
    })
  } catch (error) {
    logger.error('Failed to start server:', error)
    process.exit(1)
  }
}

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason)
})

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error)
  process.exit(1)
})

const gracefulShutdown = async (signal: string) => {
  logger.info(`${signal} received. Shutting down gracefully...`)
  
  process.exit(0)
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => gracefulShutdown('SIGINT'))

startServer()

export default app
