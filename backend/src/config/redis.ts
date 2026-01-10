import Redis from 'ioredis'
import { config } from './index.js'
import { logger } from '../utils/logger.js'

let redisClient: Redis | null = null

export const getRedisClient = (): Redis => {
  if (!redisClient) {
    redisClient = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password || undefined,
      db: config.redis.db,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000)
        return delay
      },
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    })

    redisClient.on('connect', () => {
      logger.info('Redis connected')
    })

    redisClient.on('error', (err) => {
      logger.error('Redis error:', err)
    })

    redisClient.on('close', () => {
      logger.warn('Redis connection closed')
    })

    redisClient.on('reconnecting', () => {
      logger.info('Redis reconnecting...')
    })
  }

  return redisClient
}

export const connectRedis = async (): Promise<Redis> => {
  const client = getRedisClient()
  try {
    await client.connect()
    logger.info('Redis connection established')
    return client
  } catch (error) {
    logger.warn('Redis connection failed, continuing without Redis:', error)
    return client
  }
}

export const disconnectRedis = async (): Promise<void> => {
  if (redisClient) {
    await redisClient.quit()
    redisClient = null
    logger.info('Redis connection closed')
  }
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
      return JSON.parse(data) as T
    } catch (error) {
      logger.error(`Cache get error for key ${key}:`, error)
      return null
    }
  }

  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    try {
      const serialized = JSON.stringify(value)
      await this.redis.setex(key, ttl ?? this.defaultTtl, serialized)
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
      await this.redis.zadd(key, score, member)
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
      return await this.redis.zrevrange(key, start, stop)
    } catch (error) {
      logger.error(`Cache zrevrange error for key ${key}:`, error)
      return []
    }
  }

  async zrevrangeWithScores(key: string, start: number, stop: number): Promise<Array<{ member: string; score: number }>> {
    try {
      const results = await this.redis.zrevrange(key, start, stop, 'WITHSCORES')
      const pairs: Array<{ member: string; score: number }> = []
      for (let i = 0; i < results.length; i += 2) {
        pairs.push({
          member: results[i],
          score: parseFloat(results[i + 1]),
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

  async xadd(stream: string, fields: Record<string, string>): Promise<string | null> {
    try {
      return await this.redis.xadd(stream, '*', ...Object.entries(fields).flat())
    } catch (error) {
      logger.error(`Cache xadd error for stream ${stream}:`, error)
      return null
    }
  }

  async xread(stream: string, lastId: string, count = 100, block = 5000): Promise<Array<[string, string[]]> | null> {
    try {
      const result = await this.redis.xread('BLOCK', block, 'COUNT', count, 'STREAMS', stream, lastId)
      if (!result || !result[0]) return null
      return result[0][1] as Array<[string, string[]]>
    } catch (error) {
      logger.error(`Cache xread error for stream ${stream}:`, error)
      return null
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
}
