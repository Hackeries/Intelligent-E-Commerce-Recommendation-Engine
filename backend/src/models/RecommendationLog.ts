import mongoose, { Document, Schema } from 'mongoose'
import type { Placement } from './Event.js'

export type Algorithm = 
  | 'trending' 
  | 'collaborative' 
  | 'content_based' 
  | 'hybrid'
  | 'gemini_rerank'
  | 'personalized'
  | 'similar_items'
  | 'frequently_bought_together'

export interface IRecommendationMetadata {
  candidateCount: number
  latencyMs: number
  cacheHit: boolean
  geminiLatencyMs?: number
  geminiTokensUsed?: number
  scoringMethod: string
  filters: string[]
}

export interface IRecommendationLog extends Document {
  _id: mongoose.Types.ObjectId
  userId?: mongoose.Types.ObjectId
  sessionId: string
  placement: Placement
  algorithm: Algorithm
  requestedContext: {
    seedItemId?: mongoose.Types.ObjectId
    category?: string
    limit: number
    abTestGroup?: string
  }
  itemIds: mongoose.Types.ObjectId[]
  scores: number[]
  geminiUsed: boolean
  explanation?: string
  metadata: IRecommendationMetadata
  impressions: number
  clicks: number
  conversions: number
  ctr: number
  conversionRate: number
  createdAt: Date
}

const recommendationMetadataSchema = new Schema<IRecommendationMetadata>(
  {
    candidateCount: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
    cacheHit: { type: Boolean, default: false },
    geminiLatencyMs: { type: Number },
    geminiTokensUsed: { type: Number },
    scoringMethod: { type: String, default: 'heuristic' },
    filters: { type: [String], default: [] },
  },
  { _id: false }
)

const recommendationLogSchema = new Schema<IRecommendationLog>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    sessionId: {
      type: String,
      required: true,
      index: true,
    },
    placement: {
      type: String,
      required: true,
      enum: ['home', 'pdp', 'plp', 'cart', 'checkout', 'search_results', 'recommendations', 'email', 'external'],
      index: true,
    },
    algorithm: {
      type: String,
      required: true,
      enum: [
        'trending',
        'collaborative',
        'content_based',
        'hybrid',
        'gemini_rerank',
        'personalized',
        'similar_items',
        'frequently_bought_together',
      ],
      index: true,
    },
    requestedContext: {
      seedItemId: {
        type: Schema.Types.ObjectId,
        ref: 'Product',
      },
      category: String,
      limit: { type: Number, default: 10 },
      abTestGroup: String,
    },
    itemIds: [{
      type: Schema.Types.ObjectId,
      ref: 'Product',
    }],
    scores: [{
      type: Number,
    }],
    geminiUsed: {
      type: Boolean,
      default: false,
      index: true,
    },
    explanation: {
      type: String,
      maxlength: 1000,
    },
    metadata: {
      type: recommendationMetadataSchema,
      default: () => ({
        candidateCount: 0,
        latencyMs: 0,
        cacheHit: false,
        scoringMethod: 'heuristic',
        filters: [],
      }),
    },
    impressions: {
      type: Number,
      default: 1,
      min: 0,
    },
    clicks: {
      type: Number,
      default: 0,
      min: 0,
    },
    conversions: {
      type: Number,
      default: 0,
      min: 0,
    },
    ctr: {
      type: Number,
      default: 0,
      min: 0,
      max: 1,
    },
    conversionRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 1,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform: (_, ret) => {
        delete ret.__v
        return ret
      },
    },
  }
)

recommendationLogSchema.index({ createdAt: -1 })
recommendationLogSchema.index({ algorithm: 1, createdAt: -1 })
recommendationLogSchema.index({ placement: 1, createdAt: -1 })
recommendationLogSchema.index({ geminiUsed: 1, createdAt: -1 })
recommendationLogSchema.index({ 'requestedContext.abTestGroup': 1, createdAt: -1 })
recommendationLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 })

recommendationLogSchema.methods.recordClick = function (): void {
  this.clicks += 1
  this.ctr = this.impressions > 0 ? this.clicks / this.impressions : 0
}

recommendationLogSchema.methods.recordConversion = function (): void {
  this.conversions += 1
  this.conversionRate = this.impressions > 0 ? this.conversions / this.impressions : 0
}

export const RecommendationLog = mongoose.model<IRecommendationLog>('RecommendationLog', recommendationLogSchema)
