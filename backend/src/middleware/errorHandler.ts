import { Request, Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import mongoose from 'mongoose'
import { logger } from '../utils/logger.js'
import { config } from '../config/index.js'

export class AppError extends Error {
  public readonly statusCode: number
  public readonly isOperational: boolean
  public readonly code?: string

  constructor(message: string, statusCode: number, code?: string) {
    super(message)
    this.statusCode = statusCode
    this.isOperational = true
    this.code = code

    Error.captureStackTrace(this, this.constructor)
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request') {
    super(message, 400, 'BAD_REQUEST')
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401, 'UNAUTHORIZED')
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403, 'FORBIDDEN')
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND')
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource already exists') {
    super(message, 409, 'CONFLICT')
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests') {
    super(message, 429, 'TOO_MANY_REQUESTS')
  }
}

export class InternalServerError extends AppError {
  constructor(message = 'Internal server error') {
    super(message, 500, 'INTERNAL_ERROR')
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable') {
    super(message, 503, 'SERVICE_UNAVAILABLE')
  }
}

interface ErrorResponse {
  success: false
  error: {
    message: string
    code?: string
    details?: unknown
    stack?: string
  }
}

const formatZodError = (error: ZodError): string => {
  const messages = error.errors.map((err) => {
    const path = err.path.join('.')
    return path ? `${path}: ${err.message}` : err.message
  })
  return messages.join('; ')
}

const formatMongooseError = (error: mongoose.Error.ValidationError): string => {
  const messages = Object.values(error.errors).map((err) => err.message)
  return messages.join('; ')
}

export const errorHandler = (
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = 500
  let message = 'Internal server error'
  let code: string | undefined = 'INTERNAL_ERROR'
  let details: unknown = undefined

  if (err instanceof AppError) {
    statusCode = err.statusCode
    message = err.message
    code = err.code
  } else if (err instanceof ZodError) {
    statusCode = 400
    message = formatZodError(err)
    code = 'VALIDATION_ERROR'
    details = err.errors
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400
    message = formatMongooseError(err)
    code = 'VALIDATION_ERROR'
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400
    message = `Invalid ${err.path}: ${err.value}`
    code = 'CAST_ERROR'
  } else if ((err as NodeJS.ErrnoException).code === 'ECONNREFUSED') {
    statusCode = 503
    message = 'Database connection failed'
    code = 'DB_CONNECTION_ERROR'
  } else if (err.name === 'MongoServerError' && (err as { code?: number }).code === 11000) {
    statusCode = 409
    message = 'Duplicate key error'
    code = 'DUPLICATE_KEY'
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401
    message = 'Invalid token'
    code = 'INVALID_TOKEN'
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401
    message = 'Token expired'
    code = 'TOKEN_EXPIRED'
  }

  if (statusCode >= 500) {
    logger.error('Server error:', {
      message: err.message,
      stack: err.stack,
      code,
    })
  } else {
    logger.warn('Client error:', {
      message: err.message,
      code,
      statusCode,
    })
  }

  const response: ErrorResponse = {
    success: false,
    error: {
      message,
      code,
      details: config.isDevelopment ? details : undefined,
      stack: config.isDevelopment ? err.stack : undefined,
    },
  }

  res.status(statusCode).json(response)
}

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction): void => {
  next(new NotFoundError(`Route ${req.method} ${req.path} not found`))
}

export const asyncHandler = <T>(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<T>
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}
