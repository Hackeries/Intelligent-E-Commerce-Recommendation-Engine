import dotenv from 'dotenv'
import { z } from 'zod'

dotenv.config()

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().transform(Number).default('8018'),
  API_VERSION: z.string().default('v1'),

  MONGODB_URI: z.string().default('mongodb://localhost:27017/ecommerce_recommendations'),

  REDIS_URL: z.string().optional(),
  REDIS_TOKEN: z.string().optional(),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.string().transform(Number).default('6379'),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_DB: z.string().transform(Number).default('0'),

  JWT_SECRET: z.string().default('development-secret-key'),
  JWT_EXPIRES_IN: z.string().default('7d'),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),

  RATE_LIMIT_WINDOW_MS: z.string().transform(Number).default('900000'),
  RATE_LIMIT_MAX_REQUESTS: z.string().transform(Number).default('100'),

  REC_CACHE_TTL_SECONDS: z.string().transform(Number).default('120'),
  REC_CANDIDATE_LIMIT: z.string().transform(Number).default('50'),
  REC_RESULT_LIMIT: z.string().transform(Number).default('10'),
  GEMINI_TIMEOUT_MS: z.string().transform(Number).default('5000'),
  GEMINI_CIRCUIT_THRESHOLD: z.string().transform(Number).default('5'),
  GEMINI_CIRCUIT_RESET_MS: z.string().transform(Number).default('60000'),

  ENABLE_GEMINI_RERANK: z.string().transform((v) => v === 'true').default('true'),
  ENABLE_EXPLANATIONS: z.string().transform((v) => v === 'true').default('true'),
  ENABLE_AB_TESTING: z.string().transform((v) => v === 'true').default('true'),

  CORS_ORIGIN: z.string().default('http://localhost:3000'),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors)
  throw new Error('Invalid environment variables')
}

export const config = {
  env: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  apiVersion: parsed.data.API_VERSION,
  isProduction: parsed.data.NODE_ENV === 'production',
  isDevelopment: parsed.data.NODE_ENV === 'development',

  mongodb: {
    uri: parsed.data.MONGODB_URI,
  },

  redis: {
    url: parsed.data.REDIS_URL,
    token: parsed.data.REDIS_TOKEN,
    host: parsed.data.REDIS_HOST,
    port: parsed.data.REDIS_PORT,
    password: parsed.data.REDIS_PASSWORD,
    db: parsed.data.REDIS_DB,
  },

  jwt: {
    secret: parsed.data.JWT_SECRET,
    expiresIn: parsed.data.JWT_EXPIRES_IN,
  },

  gemini: {
    apiKey: parsed.data.GEMINI_API_KEY,
    model: parsed.data.GEMINI_MODEL,
    timeoutMs: parsed.data.GEMINI_TIMEOUT_MS,
    circuitThreshold: parsed.data.GEMINI_CIRCUIT_THRESHOLD,
    circuitResetMs: parsed.data.GEMINI_CIRCUIT_RESET_MS,
  },

  rateLimit: {
    windowMs: parsed.data.RATE_LIMIT_WINDOW_MS,
    maxRequests: parsed.data.RATE_LIMIT_MAX_REQUESTS,
  },

  recommendations: {
    cacheTtlSeconds: parsed.data.REC_CACHE_TTL_SECONDS,
    candidateLimit: parsed.data.REC_CANDIDATE_LIMIT,
    resultLimit: parsed.data.REC_RESULT_LIMIT,
  },

  features: {
    geminiRerank: parsed.data.ENABLE_GEMINI_RERANK,
    explanations: parsed.data.ENABLE_EXPLANATIONS,
    abTesting: parsed.data.ENABLE_AB_TESTING,
  },

  cors: {
    origin: parsed.data.CORS_ORIGIN,
  },
} as const

export type Config = typeof config
