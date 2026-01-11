import axios from 'axios'

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1'

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
})

const getSessionId = (): string => {
  let sessionId = localStorage.getItem('sessionId')
  if (!sessionId) {
    sessionId = `sess_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 10)}`
    localStorage.setItem('sessionId', sessionId)
  }
  return sessionId
}

api.interceptors.request.use((config) => {
  config.headers['X-Session-Id'] = getSessionId()
  
  const token = localStorage.getItem('token')
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`
  }
  
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
    }
    return Promise.reject(error)
  }
)

export interface Product {
  _id: string
  sku: string
  name: string
  description: string
  shortDescription: string
  category: string
  tags: string[]
  price: number
  originalPrice?: number
  discount?: number
  images: string[]
  thumbnail: string
  attributes: Record<string, string>
  inventory: { available: number }
  rating: { average: number; count: number }
  isFeatured: boolean
}

export interface RecommendedItem {
  _id: string
  name: string
  category: string
  price: number
  originalPrice?: number
  discount?: number
  thumbnail: string
  rating: { average: number; count: number }
  score: number
}

export interface RecommendationResponse {
  placement: string
  algorithm: string
  geminiUsed: boolean
  items: RecommendedItem[]
  explanation?: string
  metadata: {
    candidateCount: number
    latencyMs: number
    cacheHit: boolean
    geminiLatencyMs?: number
  }
  recommendationId: string
}

export interface User {
  _id: string
  email: string
  name: string
  preferences: {
    favoriteCategories: string[]
    priceSensitivity: 'low' | 'medium' | 'high'
  }
  segments: string[]
}

export interface DashboardMetrics {
  overview: {
    totalUsers: number
    activeUsers24h: number
    totalProducts: number
    totalOrders: number
    totalRevenue: number
  }
  recommendations: {
    totalRequests: number
    averageLatencyMs: number
    p95LatencyMs: number
    cacheHitRate: number
    geminiUsageRate: number
    algorithmDistribution: Record<string, number>
  }
  events: {
    totalEvents24h: number
    eventsPerMinute: number
    topEventTypes: Array<{ type: string; count: number }>
  }
  trending: {
    products: Array<{ id: string; name: string; score: number }>
    categories: Array<{ category: string; views: number }>
  }
}

export const productsApi = {
  getAll: async (params?: Record<string, string>) => {
    const { data } = await api.get('/products', { params })
    return data.data.products as Product[]
  },

  getById: async (id: string) => {
    const { data } = await api.get(`/products/${id}`)
    return data.data.product as Product
  },

  getFeatured: async (limit = 10) => {
    const { data } = await api.get('/products/featured', { params: { limit } })
    return data.data.products as Product[]
  },

  getCategories: async () => {
    const { data } = await api.get('/products/categories')
    return data.data.categories
  },

  search: async (query: string) => {
    const { data } = await api.get('/products/search', { params: { q: query } })
    return data.data.products as Product[]
  },
}

export const recommendationsApi = {
  get: async (params: {
    placement: string
    seedItemId?: string
    category?: string
    limit?: number
  }): Promise<RecommendationResponse> => {
    const { data } = await api.get('/recommendations', { params })
    return data.data
  },

  getHome: async () => {
    const { data } = await api.get('/recommendations/home')
    return data.data
  },

  getTrending: async (category?: string, limit = 10): Promise<RecommendedItem[]> => {
    const { data } = await api.get('/recommendations/trending', { 
      params: { category, limit } 
    })
    return data.data.items
  },

  getSimilar: async (itemId: string, limit = 10): Promise<RecommendedItem[]> => {
    const { data } = await api.get(`/recommendations/similar/${itemId}`, {
      params: { limit }
    })
    return data.data.items
  },

  getForYou: async (limit = 10): Promise<RecommendedItem[]> => {
    const { data } = await api.get('/recommendations/for-you', {
      params: { limit }
    })
    return data.data.items
  },

  recordClick: async (recommendationId: string, itemId: string) => {
    await api.post('/recommendations/click', { recommendationId, itemId })
  },
}

export const trackingApi = {
  trackView: async (itemId: string, category?: string) => {
    await api.post('/events/view', { itemId, category, placement: 'pdp' })
  },

  trackClick: async (itemId: string, placement: string, recommendationId?: string) => {
    await api.post('/events/click', { itemId, placement, recommendationId })
  },

  trackAddToCart: async (itemId: string, quantity = 1) => {
    await api.post('/events/add-to-cart', { itemId, quantity })
  },

  trackSearch: async (query: string) => {
    await api.post('/events/search', { query })
  },

  batchTrack: async (events: Array<{
    type: string
    itemId?: string
    context?: Record<string, unknown>
  }>) => {
    await api.post('/events', { events })
  },
}

export const authApi = {
  login: async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email, password })
    if (data.data.token) {
      localStorage.setItem('token', data.data.token)
    }
    return data.data
  },

  register: async (email: string, password: string, name: string) => {
    const { data } = await api.post('/auth/register', { email, password, name })
    if (data.data.token) {
      localStorage.setItem('token', data.data.token)
    }
    return data.data
  },

  logout: async () => {
    await api.post('/auth/logout')
    localStorage.removeItem('token')
  },

  getMe: async (): Promise<User> => {
    const { data } = await api.get('/auth/me')
    return data.data.user
  },
}

export const analyticsApi = {
  getDashboard: async (): Promise<DashboardMetrics> => {
    const { data } = await api.get('/admin/dashboard')
    return data.data
  },

  getHealth: async () => {
    const { data } = await api.get('/admin/health')
    return data.data
  },

  getRecommendationMetrics: async () => {
    const { data } = await api.get('/admin/metrics/recommendations')
    return data.data
  },

  getAlgorithmPerformance: async () => {
    const { data } = await api.get('/admin/metrics/algorithms')
    return data.data
  },
}
