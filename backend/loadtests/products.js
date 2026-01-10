import http from 'k6/http'
import { check, sleep } from 'k6'
import { randomString } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js'

export const options = {
  scenarios: {
    smoke: {
      executor: 'constant-vus',
      vus: 1,
      duration: '1m',
      tags: { test_type: 'smoke' },
    },
    load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 30 },
        { duration: '5m', target: 30 },
        { duration: '2m', target: 0 },
      ],
      startTime: '1m',
      tags: { test_type: 'load' },
    },
    search_stress: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 20 },
        { duration: '3m', target: 50 },
        { duration: '2m', target: 0 },
      ],
      startTime: '10m',
      tags: { test_type: 'search_stress' },
      exec: 'searchTest',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:list}': ['p(95)<400'],
    'http_req_duration{endpoint:detail}': ['p(95)<300'],
    'http_req_duration{endpoint:search}': ['p(95)<600'],
  },
}

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3001/api/v1'

const PRODUCT_IDS = [
  '507f1f77bcf86cd799439011',
  '507f1f77bcf86cd799439012',
  '507f1f77bcf86cd799439013',
  '507f1f77bcf86cd799439014',
  '507f1f77bcf86cd799439015',
]

const SEARCH_QUERIES = [
  'ring',
  'necklace',
  'bracelet',
  'earrings',
  'gold',
  'silver',
  'diamond',
  'pendant',
  'chain',
  'watch',
]

function getHeaders() {
  return {
    'Content-Type': 'application/json',
    'X-Session-Id': `session-${randomString(16)}`,
  }
}

function getRandomProductId() {
  return PRODUCT_IDS[Math.floor(Math.random() * PRODUCT_IDS.length)]
}

function getRandomSearchQuery() {
  return SEARCH_QUERIES[Math.floor(Math.random() * SEARCH_QUERIES.length)]
}

export default function () {
  const headers = getHeaders()

  // Test product list with pagination
  const pages = [1, 2, 3]
  const page = pages[Math.floor(Math.random() * pages.length)]
  const limit = 20

  const listRes = http.get(`${BASE_URL}/products?page=${page}&limit=${limit}`, {
    headers,
    tags: { endpoint: 'list' },
  })
  check(listRes, {
    'product list status is 200': (r) => r.status === 200,
    'product list has data': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.success !== false && (body.data || body.products || Array.isArray(body))
      } catch {
        return false
      }
    },
  })

  sleep(0.5)

  // Test single product detail
  const productId = getRandomProductId()
  const detailRes = http.get(`${BASE_URL}/products/${productId}`, {
    headers,
    tags: { endpoint: 'detail' },
  })
  check(detailRes, {
    'product detail status is 200 or 404': (r) => r.status === 200 || r.status === 404,
    'product detail response valid': (r) => {
      try {
        JSON.parse(r.body)
        return true
      } catch {
        return false
      }
    },
  })

  sleep(0.5)

  // Test product search
  const query = getRandomSearchQuery()
  const searchRes = http.get(`${BASE_URL}/products/search?q=${encodeURIComponent(query)}`, {
    headers,
    tags: { endpoint: 'search' },
  })
  check(searchRes, {
    'product search status is 200': (r) => r.status === 200,
    'product search response valid': (r) => {
      try {
        JSON.parse(r.body)
        return true
      } catch {
        return false
      }
    },
  })

  sleep(1)
}

export function searchTest() {
  const headers = getHeaders()

  // Focused search performance test
  const query = getRandomSearchQuery()
  const searchRes = http.get(`${BASE_URL}/products/search?q=${encodeURIComponent(query)}`, {
    headers,
    tags: { endpoint: 'search' },
  })
  check(searchRes, {
    'search status is 200': (r) => r.status === 200,
    'search response time < 600ms': (r) => r.timings.duration < 600,
    'search has results': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.success !== false
      } catch {
        return false
      }
    },
  })

  sleep(0.3)
}
