import mongoose, { Document, Schema } from 'mongoose'

export type EventType = 
  | 'view' 
  | 'click' 
  | 'add_to_cart' 
  | 'remove_from_cart'
  | 'purchase' 
  | 'view_time'
  | 'search'
  | 'wishlist_add'
  | 'wishlist_remove'
  | 'share'
  | 'review'

export type Placement = 
  | 'home' 
  | 'pdp' 
  | 'plp' 
  | 'cart' 
  | 'checkout'
  | 'search_results'
  | 'recommendations'
  | 'email'
  | 'external'

export interface IEventContext {
  placement?: Placement
  referrer?: string
  durationMs?: number
  searchQuery?: string
  quantity?: number
  price?: number
  position?: number
  recommendationId?: string
  algorithm?: string
  sessionDuration?: number
  pageDepth?: number
}

export interface IEvent extends Document {
  _id: mongoose.Types.ObjectId
  userId?: mongoose.Types.ObjectId
  sessionId: string
  deviceId?: string
  type: EventType
  itemId?: mongoose.Types.ObjectId
  itemIds?: mongoose.Types.ObjectId[]
  category?: string
  ts: Date
  context: IEventContext
  processed: boolean
  processedAt?: Date
  createdAt: Date
}

const eventContextSchema = new Schema<IEventContext>(
  {
    placement: {
      type: String,
      enum: ['home', 'pdp', 'plp', 'cart', 'checkout', 'search_results', 'recommendations', 'email', 'external'],
    },
    referrer: String,
    durationMs: { type: Number, min: 0 },
    searchQuery: String,
    quantity: { type: Number, min: 1 },
    price: { type: Number, min: 0 },
    position: { type: Number, min: 0 },
    recommendationId: String,
    algorithm: String,
    sessionDuration: { type: Number, min: 0 },
    pageDepth: { type: Number, min: 0 },
  },
  { _id: false }
)

const eventSchema = new Schema<IEvent>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    sessionId: {
      type: String,
      required: [true, 'Session ID is required'],
      index: true,
    },
    deviceId: {
      type: String,
      index: true,
    },
    type: {
      type: String,
      required: [true, 'Event type is required'],
      enum: [
        'view',
        'click',
        'add_to_cart',
        'remove_from_cart',
        'purchase',
        'view_time',
        'search',
        'wishlist_add',
        'wishlist_remove',
        'share',
        'review',
      ],
      index: true,
    },
    itemId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      index: true,
    },
    itemIds: [{
      type: Schema.Types.ObjectId,
      ref: 'Product',
    }],
    category: {
      type: String,
      index: true,
    },
    ts: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    context: {
      type: eventContextSchema,
      default: () => ({}),
    },
    processed: {
      type: Boolean,
      default: false,
      index: true,
    },
    processedAt: {
      type: Date,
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

eventSchema.index({ userId: 1, ts: -1 })
eventSchema.index({ itemId: 1, ts: -1 })
eventSchema.index({ type: 1, ts: -1 })
eventSchema.index({ sessionId: 1, ts: -1 })
eventSchema.index({ processed: 1, ts: 1 })
eventSchema.index({ ts: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 })

export const Event = mongoose.model<IEvent>('Event', eventSchema)
