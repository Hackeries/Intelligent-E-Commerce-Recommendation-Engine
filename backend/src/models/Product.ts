import mongoose, { Document, Schema } from 'mongoose'

export interface IProductAttributes {
  brand?: string
  color?: string
  size?: string
  material?: string
  weight?: string
  [key: string]: string | undefined
}

export interface IProductInventory {
  available: number
  reserved: number
  sold: number
}

export interface IProductRating {
  average: number
  count: number
}

export interface IProduct extends Document {
  _id: mongoose.Types.ObjectId
  sku: string
  name: string
  description: string
  shortDescription: string
  category: string
  subcategory?: string
  tags: string[]
  price: number
  originalPrice?: number
  discount?: number
  images: string[]
  thumbnail: string
  attributes: IProductAttributes
  inventory: IProductInventory
  rating: IProductRating
  isFeatured: boolean
  isActive: boolean
  viewCount: number
  purchaseCount: number
  createdAt: Date
  updatedAt: Date
}

const productAttributesSchema = new Schema<IProductAttributes>(
  {
    brand: String,
    color: String,
    size: String,
    material: String,
    weight: String,
  },
  { _id: false, strict: false }
)

const productInventorySchema = new Schema<IProductInventory>(
  {
    available: { type: Number, default: 0, min: 0 },
    reserved: { type: Number, default: 0, min: 0 },
    sold: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
)

const productRatingSchema = new Schema<IProductRating>(
  {
    average: { type: Number, default: 0, min: 0, max: 5 },
    count: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
)

const productSchema = new Schema<IProduct>(
  {
    sku: {
      type: String,
      required: [true, 'SKU is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: [200, 'Product name cannot exceed 200 characters'],
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
      maxlength: [5000, 'Description cannot exceed 5000 characters'],
    },
    shortDescription: {
      type: String,
      maxlength: [500, 'Short description cannot exceed 500 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      index: true,
    },
    subcategory: {
      type: String,
      trim: true,
      index: true,
    },
    tags: {
      type: [String],
      default: [],
      index: true,
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
    },
    originalPrice: {
      type: Number,
      min: [0, 'Original price cannot be negative'],
    },
    discount: {
      type: Number,
      min: [0, 'Discount cannot be negative'],
      max: [100, 'Discount cannot exceed 100%'],
    },
    images: {
      type: [String],
      default: [],
    },
    thumbnail: {
      type: String,
      default: '',
    },
    attributes: {
      type: productAttributesSchema,
      default: () => ({}),
    },
    inventory: {
      type: productInventorySchema,
      default: () => ({ available: 0, reserved: 0, sold: 0 }),
    },
    rating: {
      type: productRatingSchema,
      default: () => ({ average: 0, count: 0 }),
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    viewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    purchaseCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v
        return ret
      },
    },
  }
)

productSchema.index({ category: 1, isActive: 1 })
productSchema.index({ tags: 1 })
productSchema.index({ price: 1 })
productSchema.index({ 'rating.average': -1 })
productSchema.index({ createdAt: -1 })
productSchema.index({ purchaseCount: -1 })
productSchema.index({ viewCount: -1 })
productSchema.index({ name: 'text', description: 'text', tags: 'text' })

productSchema.virtual('isOnSale').get(function () {
  return this.discount && this.discount > 0
})

productSchema.virtual('inStock').get(function () {
  return this.inventory.available > 0
})

export const Product = mongoose.model<IProduct>('Product', productSchema)
