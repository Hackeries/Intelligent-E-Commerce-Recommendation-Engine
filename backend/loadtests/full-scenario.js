import http from 'k6/http'
import { check, sleep } from 'k6'
import { randomString } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js'

export const options = {
  scenarios: {
    realistic_users: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 10 },
        { duration: '5m', target: 25 },
        { duration: '3m', target: 25 },
        { duration: '2m', target: 0 },
      ],
      tags: { test_type: 'realistic' },
    },
    peak_traffic: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 50 },
        { duration: '3m', target: 50 },
        { duration: '1m', target: 0 },
      ],
      startTime: '15m',
      tags: { test_type: 'peak' },
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<800'],
    http_req_failed: ['rate<0.02'],
    'http_req_duration{step:browse}': ['p(95)<500'],
    'http_req_duration{step:recommendations}': ['p(95)<500'],
    'http_req_duration{step:product_detail}': ['p(95)<400'],
    'http_req_duration{step:tracking}': ['p(95)<300'],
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

const SEARCH_QUERIES = ['ring', 'necklace', 'bracelet', 'gold', 'silver', 'diamond']

function getHeaders(sessionId) {
  return {
    'Content-Type': 'application/json',
    'X-Session-Id': sessionId,
  }
}

function getRandomProductId() {
  return PRODUCT_IDS[Math.floor(Math.random() * PRODUCT_IDS.length)]
}

function getRandomSearchQuery() {
  return SEARCH_QUERIES[Math.floor(Math.random() * SEARCH_QUERIES.length)]
}

function thinkTime(min = 1, max = 3) {
  const duration = Math.random() * (max - min) + min
  sleep(duration)
}

function trackEvent(sessionId, eventType, productId, headers) {
  const event = {
    eventType,
    productId,
    sessionId,
    timestamp: new Date().toISOString(),
    metadata: {
      source: 'load_test_journey',
    },
  }

  const res = http.post(`${BASE_URL}/events`, JSON.stringify(event), {
    headers,
    tags: { step: 'tracking' },
  })

  check(res, {
    'event tracked successfully': (r) => r.status === 200 || r.status === 201,
  })
}

export default function () {
  const sessionId = `session-${randomString(16)}`
  const headers = getHeaders(sessionId)

  // Step 1: User lands on homepage, get home recommendations
  const homeRecsRes = http.get(`${BASE_URL}/recommendations?placement=home`, {
    headers,
    tags: { step: 'recommendations' },
  })
  check(homeRecsRes, {
    'home recommendations loaded': (r) => r.status === 200,
  })

  thinkTime(2, 4)

  // Step 2: User browses product list
  const productsRes = http.get(`${BASE_URL}/products?page=1&limit=20`, {
    headers,
    tags: { step: 'browse' },
  })
  check(productsRes, {
    'products list loaded': (r) => r.status === 200,
  })

  // Track page view
  trackEvent(sessionId, 'view', null, headers)

  thinkTime(2, 5)

  // Step 3: User clicks on a product (view product detail)
  const productId = getRandomProductId()
  const productRes = http.get(`${BASE_URL}/products/${productId}`, {
    headers,
    tags: { step: 'product_detail' },
  })
  check(productRes, {
    'product detail loaded': (r) => r.status === 200 || r.status === 404,
  })

  // Track product view
  trackEvent(sessionId, 'view', productId, headers)

  thinkTime(1, 3)

  // Track click
  trackEvent(sessionId, 'click', productId, headers)

  // Step 4: Get similar product recommendations
  const similarRes = http.get(`${BASE_URL}/recommendations/similar/${productId}`, {
    headers,
    tags: { step: 'recommendations' },
  })
  check(similarRes, {
    'similar recommendations loaded': (r) => r.status === 200 || r.status === 404,
  })

  thinkTime(2, 4)

  // Step 5: User decides to add to cart (30% chance)
  if (Math.random() < 0.3) {
    trackEvent(sessionId, 'add_to_cart', productId, headers)
    thinkTime(1, 2)
  }

  // Step 6: User searches for something (50% chance)
  if (Math.random() < 0.5) {
    const query = getRandomSearchQuery()
    const searchRes = http.get(`${BASE_URL}/products/search?q=${encodeURIComponent(query)}`, {
      headers,
      tags: { step: 'browse' },
    })
    check(searchRes, {
      'search results loaded': (r) => r.status === 200,
    })

    thinkTime(2, 4)

    // Click on a search result
    const searchProductId = getRandomProductId()
    const searchProductRes = http.get(`${BASE_URL}/products/${searchProductId}`, {
      headers,
      tags: { step: 'product_detail' },
    })
    check(searchProductRes, {
      'search result product loaded': (r) => r.status === 200 || r.status === 404,
    })

    trackEvent(sessionId, 'view', searchProductId, headers)
    trackEvent(sessionId, 'click', searchProductId, headers)

    thinkTime(1, 3)
  }

  // Step 7: Get personalized recommendations before leaving
  const forYouRes = http.get(`${BASE_URL}/recommendations/for-you`, {
    headers,
    tags: { step: 'recommendations' },
  })
  check(forYouRes, {
    'for-you recommendations loaded': (r) => r.status === 200,
  })

  thinkTime(1, 2)
}

export function handleSummary(data) {
  const summary = {
    totalRequests: data.metrics.http_reqs.values.count,
    avgResponseTime: data.metrics.http_req_duration.values.avg,
    p95ResponseTime: data.metrics.http_req_duration.values['p(95)'],
    errorRate: data.metrics.http_req_failed.values.rate,
    throughput: data.metrics.http_reqs.values.rate,
  }

  console.log('\n=== Full Scenario Summary ===')
  console.log(`Total Requests: ${summary.totalRequests}`)
  console.log(`Avg Response Time: ${summary.avgResponseTime.toFixed(2)}ms`)
  console.log(`P95 Response Time: ${summary.p95ResponseTime.toFixed(2)}ms`)
  console.log(`Error Rate: ${(summary.errorRate * 100).toFixed(2)}%`)
  console.log(`Throughput: ${summary.throughput.toFixed(2)} req/s`)
  console.log('=============================\n')

  return {
    stdout: JSON.stringify(summary, null, 2),
  }
}
