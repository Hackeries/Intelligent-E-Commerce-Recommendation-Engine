import { Response } from 'express'
import { z } from 'zod'
import mongoose from 'mongoose'
import { Product } from '../models/index.js'
import { type AuthenticatedRequest } from '../middleware/index.js'
import { asyncHandler, NotFoundError, BadRequestError } from '../middleware/errorHandler.js'

const getProductsSchema = z.object({
  page: z.string().transform(Number).default('1'),
  limit: z.string().transform(Number).default('20'),
  category: z.string().optional(),
  subcategory: z.string().optional(),
  brand: z.string().optional(),
  minPrice: z.string().transform(Number).optional(),
  maxPrice: z.string().transform(Number).optional(),
  search: z.string().optional(),
  sortBy: z.enum(['price', 'rating', 'newest', 'popular']).default('popular'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  inStock: z.string().transform(v => v === 'true').optional(),
  featured: z.string().transform(v => v === 'true').optional(),
  deals: z.string().transform(v => v === 'true').optional(),
  tags: z.string().optional(),
})

const createProductSchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1).max(200),
  description: z.string().min(1).max(5000),
  shortDescription: z.string().max(500).optional(),
  category: z.string().min(1),
  subcategory: z.string().optional(),
  tags: z.array(z.string()).default([]),
  price: z.number().min(0),
  originalPrice: z.number().min(0).optional(),
  discount: z.number().min(0).max(100).optional(),
  images: z.array(z.string()).default([]),
  thumbnail: z.string().optional(),
  attributes: z.record(z.string()).default({}),
  inventory: z.object({
    available: z.number().min(0).default(0),
  }).optional(),
  isFeatured: z.boolean().default(false),
})

export const getProducts = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const params = getProductsSchema.parse(req.query)
  
  const query: Record<string, unknown> = { isActive: true }

  if (params.category) {
    query.category = params.category
  }
  if (params.subcategory) {
    query.subcategory = params.subcategory
  }
  if (params.brand) {
    query['attributes.brand'] = params.brand
  }
  if (params.minPrice !== undefined || params.maxPrice !== undefined) {
    query.price = {}
    if (params.minPrice !== undefined) (query.price as Record<string, number>).$gte = params.minPrice
    if (params.maxPrice !== undefined) (query.price as Record<string, number>).$lte = params.maxPrice
  }
  if (params.inStock) {
    query['inventory.available'] = { $gt: 0 }
  }
  if (params.featured) {
    query.isFeatured = true
  }
  if (params.deals) {
    query.discount = { $gt: 0 }
  }
  if (params.tags) {
    query.tags = { $in: params.tags.split(',') }
  }
  if (params.search) {
    query.$text = { $search: params.search }
  }

  const sortOptions: Record<string, Record<string, 1 | -1>> = {
    price: { price: params.sortOrder === 'asc' ? 1 : -1 },
    rating: { 'rating.average': params.sortOrder === 'asc' ? 1 : -1 },
    newest: { createdAt: params.sortOrder === 'asc' ? 1 : -1 },
    popular: { purchaseCount: -1, viewCount: -1 },
  }

  const skip = (params.page - 1) * params.limit

  const [products, total] = await Promise.all([
    Product.find(query)
      .sort(sortOptions[params.sortBy])
      .skip(skip)
      .limit(params.limit)
      .lean(),
    Product.countDocuments(query),
  ])

  res.json({
    success: true,
    data: {
      products,
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
        hasNext: skip + products.length < total,
        hasPrev: params.page > 1,
      },
    },
  })
})

export const getProductById = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new BadRequestError('Invalid product ID')
  }

  const product = await Product.findOne({ _id: id, isActive: true }).lean()

  if (!product) {
    throw new NotFoundError('Product not found')
  }

  await Product.findByIdAndUpdate(id, { $inc: { viewCount: 1 } })

  res.json({
    success: true,
    data: { product },
  })
})

export const getProductBySlug = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { slug } = req.params

  const product = await Product.findOne({ 
    sku: slug.toUpperCase(),
    isActive: true,
  }).lean()

  if (!product) {
    throw new NotFoundError('Product not found')
  }

  await Product.findByIdAndUpdate(product._id, { $inc: { viewCount: 1 } })

  res.json({
    success: true,
    data: { product },
  })
})

export const getCategories = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const categories = await Product.aggregate([
    { $match: { isActive: true } },
    {
      $group: {
        _id: '$category',
        count: { $sum: 1 },
        subcategories: { $addToSet: '$subcategory' },
      },
    },
    { $sort: { count: -1 } },
  ])

  res.json({
    success: true,
    data: {
      categories: categories.map(c => ({
        name: c._id,
        count: c.count,
        subcategories: c.subcategories.filter(Boolean),
      })),
    },
  })
})

export const getBrands = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { category } = req.query

  const match: Record<string, unknown> = { 
    isActive: true,
    'attributes.brand': { $exists: true, $ne: null },
  }
  
  if (category) {
    match.category = category
  }

  const brands = await Product.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$attributes.brand',
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1 } },
    { $limit: 50 },
  ])

  res.json({
    success: true,
    data: {
      brands: brands.map(b => ({
        name: b._id,
        count: b.count,
      })),
    },
  })
})

export const searchProducts = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { q, limit = '10' } = req.query

  if (!q || typeof q !== 'string') {
    throw new BadRequestError('Search query is required')
  }

  const products = await Product.find(
    { 
      $text: { $search: q },
      isActive: true,
    },
    { score: { $meta: 'textScore' } }
  )
    .sort({ score: { $meta: 'textScore' } })
    .limit(parseInt(limit as string))
    .lean()

  res.json({
    success: true,
    data: { 
      products,
      query: q,
    },
  })
})

export const getFeaturedProducts = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { limit = '10' } = req.query

  const products = await Product.find({
    isActive: true,
    isFeatured: true,
    'inventory.available': { $gt: 0 },
  })
    .sort({ 'rating.average': -1 })
    .limit(parseInt(limit as string))
    .lean()

  res.json({
    success: true,
    data: { products },
  })
})

export const getNewArrivals = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { limit = '10', category } = req.query

  const query: Record<string, unknown> = {
    isActive: true,
    'inventory.available': { $gt: 0 },
  }

  if (category) {
    query.category = category
  }

  const products = await Product.find(query)
    .sort({ createdAt: -1 })
    .limit(parseInt(limit as string))
    .lean()

  res.json({
    success: true,
    data: { products },
  })
})

export const getDeals = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { limit = '10', minDiscount = '10' } = req.query

  const products = await Product.find({
    isActive: true,
    'inventory.available': { $gt: 0 },
    discount: { $gte: parseInt(minDiscount as string) },
  })
    .sort({ discount: -1 })
    .limit(parseInt(limit as string))
    .lean()

  res.json({
    success: true,
    data: { products },
  })
})

export const createProduct = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const data = createProductSchema.parse(req.body)

  const product = await Product.create({
    ...data,
    thumbnail: data.thumbnail || data.images[0] || '',
    shortDescription: data.shortDescription || data.description.substring(0, 200),
  })

  res.status(201).json({
    success: true,
    data: { product },
  })
})

export const updateProduct = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new BadRequestError('Invalid product ID')
  }

  const product = await Product.findByIdAndUpdate(
    id,
    { $set: req.body },
    { new: true, runValidators: true }
  )

  if (!product) {
    throw new NotFoundError('Product not found')
  }

  res.json({
    success: true,
    data: { product },
  })
})

export const deleteProduct = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new BadRequestError('Invalid product ID')
  }

  const product = await Product.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  )

  if (!product) {
    throw new NotFoundError('Product not found')
  }

  res.json({
    success: true,
    message: 'Product deleted successfully',
  })
})
