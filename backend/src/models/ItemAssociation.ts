import mongoose, { Document, Schema } from 'mongoose'

export interface IRelatedItem {
  relatedItemId: mongoose.Types.ObjectId
  score: number
  coViewCount: number
  coPurchaseCount: number
  lastUpdatedAt: Date
}

export interface IItemAssociation extends Document {
  _id: mongoose.Types.ObjectId
  itemId: mongoose.Types.ObjectId
  category: string
  associations: IRelatedItem[]
  totalAssociations: number
  lastCalculatedAt: Date
  createdAt: Date
  updatedAt: Date
}

const relatedItemSchema = new Schema<IRelatedItem>(
  {
    relatedItemId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    score: {
      type: Number,
      default: 0,
      min: 0,
    },
    coViewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    coPurchaseCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
)

const itemAssociationSchema = new Schema<IItemAssociation>(
  {
    itemId: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      unique: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      index: true,
    },
    associations: {
      type: [relatedItemSchema],
      default: [],
    },
    totalAssociations: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastCalculatedAt: {
      type: Date,
      default: Date.now,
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

itemAssociationSchema.index({ itemId: 1 }, { unique: true })
itemAssociationSchema.index({ category: 1 })
itemAssociationSchema.index({ lastCalculatedAt: -1 })

itemAssociationSchema.methods.getTopAssociations = function (limit = 10): IRelatedItem[] {
  return this.associations
    .sort((a: IRelatedItem, b: IRelatedItem) => b.score - a.score)
    .slice(0, limit)
}

itemAssociationSchema.methods.updateAssociation = function (
  relatedItemId: mongoose.Types.ObjectId,
  type: 'view' | 'purchase'
): void {
  const existing = this.associations.find(
    (a: IRelatedItem) => a.relatedItemId.toString() === relatedItemId.toString()
  )

  if (existing) {
    if (type === 'view') {
      existing.coViewCount += 1
      existing.score += 1
    } else {
      existing.coPurchaseCount += 1
      existing.score += 5
    }
    existing.lastUpdatedAt = new Date()
  } else {
    this.associations.push({
      relatedItemId,
      score: type === 'view' ? 1 : 5,
      coViewCount: type === 'view' ? 1 : 0,
      coPurchaseCount: type === 'purchase' ? 1 : 0,
      lastUpdatedAt: new Date(),
    })
    this.totalAssociations += 1
  }

  if (this.associations.length > 100) {
    this.associations = this.associations
      .sort((a: IRelatedItem, b: IRelatedItem) => b.score - a.score)
      .slice(0, 100)
    this.totalAssociations = this.associations.length
  }
}

export const ItemAssociation = mongoose.model<IItemAssociation>('ItemAssociation', itemAssociationSchema)
