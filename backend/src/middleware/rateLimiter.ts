import rateLimit from 'express-rate-limit'
import { Request, Response } from 'express'
import { config } from '../config/index.js'
import { TooManyRequestsError } from './errorHandler.js'
import type { AuthenticatedRequest } from './auth.js'

export const globalRateLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: { 
    success: false, 
    error: { 
      message: 'Too many requests, please try again later',
      code: 'RATE_LIMIT_EXCEEDED'
    } 
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    const authReq = req as AuthenticatedRequest
    return authReq.userId || req.ip || 'anonymous'
  },
  handler: (_req, _res, next) => {
    next(new TooManyRequestsError('Rate limit exceeded. Please try again later.'))
  },
})

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { 
    success: false, 
    error: { 
      message: 'Too many authentication attempts, please try again later',
      code: 'AUTH_RATE_LIMIT_EXCEEDED'
    } 
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
})

export const recommendationRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { 
    success: false, 
    error: { 
      message: 'Too many recommendation requests, please try again later',
      code: 'REC_RATE_LIMIT_EXCEEDED'
    } 
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    const authReq = req as AuthenticatedRequest
    return authReq.userId || authReq.sessionId || req.ip || 'anonymous'
  },
})

export const eventRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  message: { 
    success: false, 
    error: { 
      message: 'Too many tracking events, please try again later',
      code: 'EVENT_RATE_LIMIT_EXCEEDED'
    } 
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    const authReq = req as AuthenticatedRequest
    return authReq.sessionId || req.ip || 'anonymous'
  },
})

export const searchRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { 
    success: false, 
    error: { 
      message: 'Too many search requests, please try again later',
      code: 'SEARCH_RATE_LIMIT_EXCEEDED'
    } 
  },
  standardHeaders: true,
  legacyHeaders: false,
})

export const apiKeyRateLimiter = (_apiKey: string) => {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 1000,
    message: { 
      success: false, 
      error: { 
        message: 'API rate limit exceeded',
        code: 'API_RATE_LIMIT_EXCEEDED'
      } 
    },
    standardHeaders: true,
    legacyHeaders: false,
  })
}

export const createDynamicRateLimiter = (
  windowMs: number,
  maxRequests: number,
  keyPrefix = 'dynamic'
) => {
  return rateLimit({
    windowMs,
    max: maxRequests,
    message: { 
      success: false, 
      error: { 
        message: 'Rate limit exceeded',
        code: `${keyPrefix.toUpperCase()}_RATE_LIMIT_EXCEEDED`
      } 
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) => {
      const authReq = req as AuthenticatedRequest
      return `${keyPrefix}:${authReq.userId || authReq.sessionId || req.ip}`
    },
  })
}

export const rateLimitInfo = (_req: Request, res: Response): void => {
  const info = {
    limit: res.getHeader('X-RateLimit-Limit'),
    remaining: res.getHeader('X-RateLimit-Remaining'),
    reset: res.getHeader('X-RateLimit-Reset'),
  }
  res.json({ success: true, data: info })
}
