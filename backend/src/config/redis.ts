import { Redis } from '@upstash/redis'
import { config } from './index.js'
import { logger } from '../utils/logger.js'

let redisClient: Redis | null = null

export const getRedisClient = (): Redis => {
  if (!redisClient) {
    if (config.redis.url && config.redis.token) {
      redisClient = new Redis({
        url: config.redis.url,
        token: config.redis.token,
      })
      logger.info('Upstash Redis client initialized')
    } else {
      logger.warn('Redis URL or token not configured, using mock client')
      // Return a mock client that does nothing
      redisClient = {
        get: async () => null,
        set: async () => 'OK',
        del: async () => 1,
        exists: async () => 0,
        zadd: async () => 1,
        zincrby: async () => 0,
        zrange: async () => [],
        expire: async () => 1,
        incr: async () => 1,
        incrby: async () => 0,
      } as unknown as Redis
    }
  }

  return redisClient
}

export const connectRedis = async (): Promise<Redis> => {
  const client = getRedisClient()
  try {
    // Test connection with a simple ping
    if (config.redis.url && config.redis.token) {
      await client.ping()
      logger.info('Redis connection established')
    }
    return client
  } catch (error) {
    logger.warn('Redis connection failed, continuing without Redis:', error)
    return client
  }
}

export const disconnectRedis = async (): Promise<void> => {
  redisClient = null
  logger.info('Redis connection closed')
}

export class CacheService {
  private redis: Redis
  private defaultTtl: number

  constructor(redis: Redis, defaultTtl = 300) {
    this.redis = redis
    this.defaultTtl = defaultTtl
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await this.redis.get(key)
      if (!data) return null
      if (typeof data === 'string') {
        return JSON.parse(data) as T
      }
      return data as T
    } catch (error) {
      logger.error(`Cache get error for key ${key}:`, error)
      return null
    }
  }

  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    try {
      const serialized = JSON.stringify(value)
      await this.redis.set(key, serialized, { ex: ttl ?? this.defaultTtl })
    } catch (error) {
      logger.error(`Cache set error for key ${key}:`, error)
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.redis.del(key)
    } catch (error) {
      logger.error(`Cache delete error for key ${key}:`, error)
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.redis.exists(key)
      return result === 1
    } catch (error) {
      logger.error(`Cache exists error for key ${key}:`, error)
      return false
    }
  }

  async zadd(key: string, score: number, member: string): Promise<void> {
    try {
      await this.redis.zadd(key, { score, member })
    } catch (error) {
      logger.error(`Cache zadd error for key ${key}:`, error)
    }
  }

  async zincrby(key: string, increment: number, member: string): Promise<void> {
    try {
      await this.redis.zincrby(key, increment, member)
    } catch (error) {
      logger.error(`Cache zincrby error for key ${key}:`, error)
    }
  }

  async zrevrange(key: string, start: number, stop: number): Promise<string[]> {
    try {
      const result = await this.redis.zrange(key, start, stop, { rev: true })
      return result as string[]
    } catch (error) {
      logger.error(`Cache zrevrange error for key ${key}:`, error)
      return []
    }
  }

  async zrevrangeWithScores(key: string, start: number, stop: number): Promise<Array<{ member: string; score: number }>> {
    try {
      const result = await this.redis.zrange(key, start, stop, { rev: true, withScores: true })
      const pairs: Array<{ member: string; score: number }> = []
      for (let i = 0; i < result.length; i += 2) {
        pairs.push({
          member: result[i] as string,
          score: result[i + 1] as number,
        })
      }
      return pairs
    } catch (error) {
      logger.error(`Cache zrevrangeWithScores error for key ${key}:`, error)
      return []
    }
  }

  async expire(key: string, ttl: number): Promise<void> {
    try {
      await this.redis.expire(key, ttl)
    } catch (error) {
      logger.error(`Cache expire error for key ${key}:`, error)
    }
  }

  async incr(key: string): Promise<number> {
    try {
      return await this.redis.incr(key)
    } catch (error) {
      logger.error(`Cache incr error for key ${key}:`, error)
      return 0
    }
  }

  async incrby(key: string, amount: number): Promise<number> {
    try {
      return await this.redis.incrby(key, amount)
    } catch (error) {
      logger.error(`Cache incrby error for key ${key}:`, error)
      return 0
    }
  }

  async xadd(stream: string, fields: Record<string, string>): Promise<string | null> {
    // Upstash REST API doesn't support XADD directly in the same way
    // We'll simulate it using a sorted set for the worker
    try {
      const id = `${Date.now()}-0`
      await this.redis.zadd(stream, { score: Date.now(), member: JSON.stringify({ id, ...fields }) })
      return id
    } catch (error) {
      logger.error(`Cache xadd error for stream ${stream}:`, error)
      return null
    }
  }
}
