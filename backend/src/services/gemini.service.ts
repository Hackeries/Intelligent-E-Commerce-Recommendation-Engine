import { GoogleGenerativeAI, GenerativeModel } from '@google/generative-ai'
import { config } from '../config/index.js'
import { logger } from '../utils/logger.js'
import { CacheService } from '../config/redis.js'
import type { IProduct } from '../models/index.js'

export interface GeminiRerankResult {
  rankedItemIds: string[]
  explanation: string
  scores: number[]
  tokensUsed: number
  latencyMs: number
}

export interface UserContext {
  segments: string[]
  topCategories: string[]
  priceRange: { min: number; max: number; average: number }
  recentViews: string[]
  recentPurchases: string[]
  preferredBrands: string[]
}

export interface ProductSummary {
  id: string
  name: string
  category: string
  price: number
  brand?: string
  rating: number
}

export class CircuitBreaker {
  private failures = 0
  private lastFailureTime = 0
  private state: 'closed' | 'open' | 'half-open' = 'closed'
  
  constructor(
    private threshold: number,
    private resetTimeMs: number
  ) {}

  canExecute(): boolean {
    if (this.state === 'closed') return true
    
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime > this.resetTimeMs) {
        this.state = 'half-open'
        return true
      }
      return false
    }
    
    return true
  }

  recordSuccess(): void {
    this.failures = 0
    this.state = 'closed'
  }

  recordFailure(): void {
    this.failures++
    this.lastFailureTime = Date.now()
    
    if (this.failures >= this.threshold) {
      this.state = 'open'
      logger.warn('Circuit breaker opened due to failures', { 
        failures: this.failures 
      })
    }
  }

  getState(): 'closed' | 'open' | 'half-open' {
    return this.state
  }
}

export class GeminiService {
  private model: GenerativeModel | null = null
  private circuitBreaker: CircuitBreaker
  private cache: CacheService | null = null

  constructor(cacheService?: CacheService) {
    this.cache = cacheService || null
    this.circuitBreaker = new CircuitBreaker(
      config.gemini.circuitThreshold,
      config.gemini.circuitResetMs
    )

    if (config.gemini.apiKey) {
      const genAI = new GoogleGenerativeAI(config.gemini.apiKey)
      this.model = genAI.getGenerativeModel({ 
        model: config.gemini.model,
        generationConfig: {
          temperature: 0.3,
          topK: 20,
          topP: 0.8,
          maxOutputTokens: 1024,
        },
      })
      logger.info('Gemini service initialized')
    } else {
      logger.warn('Gemini API key not configured, AI features disabled')
    }
  }

  isAvailable(): boolean {
    return this.model !== null && 
           config.features.geminiRerank && 
           this.circuitBreaker.canExecute()
  }

  async rerankProducts(
    userContext: UserContext,
    products: ProductSummary[],
    placement: string,
    seedProductName?: string
  ): Promise<GeminiRerankResult | null> {
    if (!this.isAvailable()) {
      logger.debug('Gemini not available for reranking')
      return null
    }

    const cacheKey = this.generateCacheKey(userContext, products, placement)
    
    if (this.cache) {
      const cached = await this.cache.get<GeminiRerankResult>(cacheKey)
      if (cached) {
        logger.debug('Gemini rerank cache hit')
        return { ...cached, latencyMs: 0 }
      }
    }

    const startTime = Date.now()

    try {
      const prompt = this.buildRerankPrompt(userContext, products, placement, seedProductName)
      
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Gemini timeout')), config.gemini.timeoutMs)
      })

      const resultPromise = this.model!.generateContent(prompt)
      
      const result = await Promise.race([resultPromise, timeoutPromise])
      const response = result.response
      const text = response.text()

      const parsed = this.parseRerankResponse(text, products)
      const latencyMs = Date.now() - startTime

      const geminiResult: GeminiRerankResult = {
        rankedItemIds: parsed.rankedItemIds,
        explanation: parsed.explanation,
        scores: parsed.scores,
        tokensUsed: response.usageMetadata?.totalTokenCount || 0,
        latencyMs,
      }

      this.circuitBreaker.recordSuccess()

      if (this.cache) {
        await this.cache.set(cacheKey, geminiResult, 300)
      }

      logger.info('Gemini rerank completed', {
        latencyMs,
        itemCount: products.length,
        tokensUsed: geminiResult.tokensUsed,
      })

      return geminiResult
    } catch (error) {
      this.circuitBreaker.recordFailure()
      logger.error('Gemini rerank failed:', error)
      return null
    }
  }

  async generateProductDescription(product: IProduct): Promise<string | null> {
    if (!this.isAvailable()) return null

    try {
      const prompt = `Generate a compelling, SEO-friendly product description (2-3 sentences) for:
      
Product: ${product.name}
Category: ${product.category}
Brand: ${product.attributes.brand || 'Unknown'}
Price: $${product.price}
Tags: ${product.tags.join(', ')}

Description should highlight key benefits and appeal to customers. Be concise and engaging.`

      const result = await this.model!.generateContent(prompt)
      return result.response.text().trim()
    } catch (error) {
      logger.error('Gemini description generation failed:', error)
      return null
    }
  }

  async generateUserSegments(
    categoryAffinity: Record<string, number>,
    purchaseHistory: number,
    averageOrderValue: number
  ): Promise<string[]> {
    if (!this.isAvailable()) return []

    try {
      const topCategories = Object.entries(categoryAffinity)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([cat]) => cat)

      const prompt = `Based on this customer profile, suggest 2-4 customer segment labels:

Top Categories: ${topCategories.join(', ')}
Total Purchases: ${purchaseHistory}
Average Order Value: $${averageOrderValue.toFixed(2)}

Return ONLY a JSON array of segment strings like ["tech_enthusiast", "bargain_hunter"].
Possible segments: tech_enthusiast, fashion_forward, bargain_hunter, premium_shopper, 
frequent_buyer, casual_browser, sports_lover, home_decorator, gift_buyer, eco_conscious`

      const result = await this.model!.generateContent(prompt)
      const text = result.response.text().trim()
      
      const jsonMatch = text.match(/\[.*\]/s)
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0])
      }
      
      return []
    } catch (error) {
      logger.error('Gemini segment generation failed:', error)
      return []
    }
  }

  private buildRerankPrompt(
    userContext: UserContext,
    products: ProductSummary[],
    placement: string,
    seedProductName?: string
  ): string {
    const productList = products
      .map((p, i) => `${i + 1}. [${p.id}] ${p.name} - ${p.category} - $${p.price} - ${p.rating}★`)
      .join('\n')

    const contextStr = seedProductName 
      ? `The user is viewing: "${seedProductName}"`
      : `The user is on the ${placement} page`

    return `You are an e-commerce recommendation system. Rerank these products for a personalized experience.

USER PROFILE:
- Segments: ${userContext.segments.join(', ') || 'new user'}
- Favorite categories: ${userContext.topCategories.join(', ') || 'exploring'}
- Price preference: $${userContext.priceRange.min}-$${userContext.priceRange.max} (avg: $${userContext.priceRange.average.toFixed(0)})
- Preferred brands: ${userContext.preferredBrands.join(', ') || 'none specified'}
- Recent views: ${userContext.recentViews.slice(0, 3).join(', ') || 'none'}

CONTEXT: ${contextStr}

PRODUCTS TO RANK:
${productList}

INSTRUCTIONS:
1. Rank all products by relevance to this user (most relevant first)
2. Consider user's category preferences, price range, and browsing context
3. Provide a brief explanation (1-2 sentences) for why these products match

RESPOND IN EXACTLY THIS JSON FORMAT:
{
  "ranked_ids": ["id1", "id2", ...],
  "explanation": "Because you enjoy... we selected...",
  "scores": [0.95, 0.88, ...]
}

Return ONLY the JSON, no other text.`
  }

  private parseRerankResponse(
    text: string,
    originalProducts: ProductSummary[]
  ): { rankedItemIds: string[]; explanation: string; scores: number[] } {
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/m)
      if (!jsonMatch) {
        throw new Error('No JSON found in response')
      }

      const parsed = JSON.parse(jsonMatch[0])
      
      const validIds = new Set(originalProducts.map(p => p.id))
      const rankedIds = (parsed.ranked_ids || []).filter((id: string) => validIds.has(id))
      
      originalProducts.forEach(p => {
        if (!rankedIds.includes(p.id)) {
          rankedIds.push(p.id)
        }
      })

      return {
        rankedItemIds: rankedIds,
        explanation: parsed.explanation || 'Personalized recommendations based on your preferences.',
        scores: parsed.scores || rankedIds.map((_: string, i: number) => 1 - i * 0.05),
      }
    } catch (error) {
      logger.warn('Failed to parse Gemini response, using original order:', error)
      return {
        rankedItemIds: originalProducts.map(p => p.id),
        explanation: 'Recommended products based on popularity and relevance.',
        scores: originalProducts.map((_, i) => 1 - i * 0.05),
      }
    }
  }

  private generateCacheKey(
    userContext: UserContext,
    products: ProductSummary[],
    placement: string
  ): string {
    const userHash = Buffer.from(
      JSON.stringify({
        segments: userContext.segments,
        topCategories: userContext.topCategories.slice(0, 3),
      })
    ).toString('base64').slice(0, 16)

    const productHash = Buffer.from(
      products.map(p => p.id).sort().join(',')
    ).toString('base64').slice(0, 16)

    return `gemini:rerank:${placement}:${userHash}:${productHash}`
  }

  getCircuitState(): string {
    return this.circuitBreaker.getState()
  }
}
