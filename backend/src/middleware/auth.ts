import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../config/index.js'
import { User, type IUser } from '../models/index.js'
import { UnauthorizedError, asyncHandler } from './errorHandler.js'
import { logger } from '../utils/logger.js'

export interface JwtPayload {
  userId: string
  email: string
  iat: number
  exp: number
}

export interface AuthenticatedRequest extends Request {
  user?: IUser
  userId?: string
  sessionId: string
  deviceId?: string
}

export const generateToken = (user: IUser): string => {
  const payload = {
    userId: user._id.toString(),
    email: user.email,
  }

  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  })
}

export const verifyToken = (token: string): JwtPayload => {
  return jwt.verify(token, config.jwt.secret) as JwtPayload
}

export const extractToken = (req: Request): string | null => {
  const authHeader = req.headers.authorization
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7)
  }

  if (req.cookies?.token) {
    return req.cookies.token
  }

  return null
}

export const authenticate = asyncHandler(
  async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const token = extractToken(req)

    if (!token) {
      throw new UnauthorizedError('Authentication required')
    }

    try {
      const decoded = verifyToken(token)
      
      const user = await User.findById(decoded.userId).select('-password')
      
      if (!user) {
        throw new UnauthorizedError('User not found')
      }

      if (!user.isActive) {
        throw new UnauthorizedError('User account is deactivated')
      }

      req.user = user
      req.userId = user._id.toString()

      await User.findByIdAndUpdate(user._id, { lastActiveAt: new Date() })

      next()
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new UnauthorizedError('Invalid token')
      }
      if (error instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedError('Token expired')
      }
      throw error
    }
  }
)

export const optionalAuth = asyncHandler(
  async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const token = extractToken(req)

    if (!token) {
      return next()
    }

    try {
      const decoded = verifyToken(token)
      const user = await User.findById(decoded.userId).select('-password')
      
      if (user && user.isActive) {
        req.user = user
        req.userId = user._id.toString()
      }
    } catch (error) {
      logger.debug('Optional auth failed:', error)
    }

    next()
  }
)

export const sessionMiddleware = (
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void => {
  req.sessionId = req.cookies?.sessionId || 
                  req.headers['x-session-id'] as string || 
                  generateSessionId()
  
  req.deviceId = req.headers['x-device-id'] as string

  next()
}

const generateSessionId = (): string => {
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 10)}`
}

export const requireAdmin = asyncHandler(
  async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required')
    }

    if (!req.user.segments.includes('admin')) {
      throw new UnauthorizedError('Admin access required')
    }

    next()
  }
)
