import mongoose, { Document, Schema } from 'mongoose'
import bcrypt from 'bcryptjs'

export interface IUserPreferences {
  favoriteCategories: string[]
  priceSensitivity: 'low' | 'medium' | 'high'
  styleProfile?: string
}

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId
  email: string
  password: string
  name: string
  avatar?: string
  preferences: IUserPreferences
  segments: string[]
  lastActiveAt: Date
  isActive: boolean
  createdAt: Date
  updatedAt: Date
  comparePassword(candidatePassword: string): Promise<boolean>
}

const userPreferencesSchema = new Schema<IUserPreferences>(
  {
    favoriteCategories: { type: [String], default: [] },
    priceSensitivity: { 
      type: String, 
      enum: ['low', 'medium', 'high'], 
      default: 'medium' 
    },
    styleProfile: { type: String },
  },
  { _id: false }
)

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    avatar: {
      type: String,
    },
    preferences: {
      type: userPreferencesSchema,
      default: () => ({
        favoriteCategories: [],
        priceSensitivity: 'medium',
      }),
    },
    segments: {
      type: [String],
      default: [],
      index: true,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        delete ret.password
        delete ret.__v
        return ret
      },
    },
  }
)

userSchema.index({ email: 1 }, { unique: true })
userSchema.index({ segments: 1 })
userSchema.index({ lastActiveAt: -1 })
userSchema.index({ createdAt: -1 })

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next()
  
  const salt = await bcrypt.genSalt(12)
  this.password = await bcrypt.hash(this.password, salt)
  next()
})

userSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password)
}

export const User = mongoose.model<IUser>('User', userSchema)
