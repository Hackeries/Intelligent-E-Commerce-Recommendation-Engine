import mongoose, { Document, Schema } from 'mongoose'

export interface ICategoryAffinity {
  [category: string]: number
}

export interface IItemAffinity {
  [itemId: string]: number
}

export interface IUserFeatures extends Document {
  _id: mongoose.Types.ObjectId
  userId: mongoose.Types.ObjectId
  lastUpdatedAt: Date
  categoryAffinity: Map<string, number>
  itemAffinity: Map<string, number>
  brandAffinity: Map<string, number>
  priceRange: {
    min: number
    max: number
    average: number
  }
  lastViewedItems: mongoose.Types.ObjectId[]
  lastPurchasedItems: mongoose.Types.ObjectId[]
  lastSearchQueries: string[]
  averageOrderValue: number
  totalOrders: number
  totalViews: number
  totalClicks: number
  totalCartAdds: number
  conversionRate: number
  averageSessionDuration: number
  segments: string[]
  lastActiveCategories: string[]
  preferredBrands: string[]
  createdAt: Date
}

const priceRangeSchema = new Schema(
  {
    min: { type: Number, default: 0 },
    max: { type: Number, default: 0 },
    average: { type: Number, default: 0 },
  },
  { _id: false }
)

const userFeaturesSchema = new Schema<IUserFeatures>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    categoryAffinity: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    itemAffinity: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    brandAffinity: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
    priceRange: {
      type: priceRangeSchema,
      default: () => ({ min: 0, max: 0, average: 0 }),
    },
    lastViewedItems: [{
      type: Schema.Types.ObjectId,
      ref: 'Product',
    }],
    lastPurchasedItems: [{
      type: Schema.Types.ObjectId,
      ref: 'Product',
    }],
    lastSearchQueries: {
      type: [String],
      default: [],
    },
    averageOrderValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalOrders: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalViews: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalClicks: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalCartAdds: {
      type: Number,
      default: 0,
      min: 0,
    },
    conversionRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 1,
    },
    averageSessionDuration: {
      type: Number,
      default: 0,
      min: 0,
    },
    segments: {
      type: [String],
      default: [],
      index: true,
    },
    lastActiveCategories: {
      type: [String],
      default: [],
    },
    preferredBrands: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v
        if (ret.categoryAffinity instanceof Map) {
          ret.categoryAffinity = Object.fromEntries(ret.categoryAffinity)
        }
        if (ret.itemAffinity instanceof Map) {
          ret.itemAffinity = Object.fromEntries(ret.itemAffinity)
        }
        if (ret.brandAffinity instanceof Map) {
          ret.brandAffinity = Object.fromEntries(ret.brandAffinity)
        }
        return ret
      },
    },
  }
)

userFeaturesSchema.index({ userId: 1 }, { unique: true })
userFeaturesSchema.index({ lastUpdatedAt: -1 })
userFeaturesSchema.index({ segments: 1 })

userFeaturesSchema.methods.getTopCategories = function (limit = 5): string[] {
  const entries = Array.from(this.categoryAffinity.entries()) as [string, number][]
  return entries
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([category]) => category)
}

userFeaturesSchema.methods.getTopBrands = function (limit = 5): string[] {
  const entries = Array.from(this.brandAffinity.entries()) as [string, number][]
  return entries
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([brand]) => brand)
}

userFeaturesSchema.methods.getTopItems = function (limit = 10): string[] {
  const entries = Array.from(this.itemAffinity.entries()) as [string, number][]
  return entries
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([itemId]) => itemId)
}

export const UserFeatures = mongoose.model<IUserFeatures>('UserFeatures', userFeaturesSchema)
