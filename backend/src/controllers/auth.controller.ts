import { Response } from 'express'
import { z } from 'zod'
import { User } from '../models/index.js'
import { generateToken, type AuthenticatedRequest } from '../middleware/index.js'
import { asyncHandler, BadRequestError, UnauthorizedError, ConflictError } from '../middleware/errorHandler.js'
import { config } from '../config/index.js'

const registerSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(1, 'Name is required').max(100),
  preferences: z.object({
    favoriteCategories: z.array(z.string()).optional(),
    priceSensitivity: z.enum(['low', 'medium', 'high']).optional(),
  }).optional(),
})

const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
})

const updateProfileSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  preferences: z.object({
    favoriteCategories: z.array(z.string()).optional(),
    priceSensitivity: z.enum(['low', 'medium', 'high']).optional(),
    styleProfile: z.string().optional(),
  }).optional(),
})

export const register = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const data = registerSchema.parse(req.body)

  const existingUser = await User.findOne({ email: data.email.toLowerCase() })
  if (existingUser) {
    throw new ConflictError('User with this email already exists')
  }

  const user = await User.create({
    email: data.email.toLowerCase(),
    password: data.password,
    name: data.name,
    preferences: data.preferences || {},
    segments: ['new_user'],
  })

  const token = generateToken(user)

  res.cookie('token', token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })

  res.status(201).json({
    success: true,
    data: {
      user: {
        _id: user._id,
        email: user.email,
        name: user.name,
        preferences: user.preferences,
        segments: user.segments,
      },
      token,
    },
  })
})

export const login = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const data = loginSchema.parse(req.body)

  const user = await User.findOne({ email: data.email.toLowerCase() }).select('+password')
  
  if (!user) {
    throw new UnauthorizedError('Invalid email or password')
  }

  if (!user.isActive) {
    throw new UnauthorizedError('Account is deactivated')
  }

  const isMatch = await user.comparePassword(data.password)
  if (!isMatch) {
    throw new UnauthorizedError('Invalid email or password')
  }

  user.lastActiveAt = new Date()
  await user.save()

  const token = generateToken(user)

  res.cookie('token', token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })

  res.json({
    success: true,
    data: {
      user: {
        _id: user._id,
        email: user.email,
        name: user.name,
        preferences: user.preferences,
        segments: user.segments,
      },
      token,
    },
  })
})

export const logout = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  res.clearCookie('token')
  res.json({ success: true, message: 'Logged out successfully' })
})

export const getMe = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError('Not authenticated')
  }

  res.json({
    success: true,
    data: {
      user: req.user,
    },
  })
})

export const updateProfile = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError('Not authenticated')
  }

  const data = updateProfileSchema.parse(req.body)

  const updateData: Record<string, unknown> = {}
  
  if (data.name) {
    updateData.name = data.name
  }
  
  if (data.preferences) {
    updateData.preferences = {
      ...req.user.preferences,
      ...data.preferences,
    }
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: updateData },
    { new: true, runValidators: true }
  )

  res.json({
    success: true,
    data: { user },
  })
})

export const updatePreferences = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError('Not authenticated')
  }

  const preferencesSchema = z.object({
    favoriteCategories: z.array(z.string()).optional(),
    priceSensitivity: z.enum(['low', 'medium', 'high']).optional(),
    styleProfile: z.string().optional(),
  })

  const preferences = preferencesSchema.parse(req.body)

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { 
      $set: { 
        preferences: {
          ...req.user.preferences,
          ...preferences,
        }
      } 
    },
    { new: true }
  )

  res.json({
    success: true,
    data: { 
      preferences: user?.preferences 
    },
  })
})

export const refreshToken = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError('Not authenticated')
  }

  const token = generateToken(req.user)

  res.cookie('token', token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })

  res.json({
    success: true,
    data: { token },
  })
})
