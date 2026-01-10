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
        { duration: '2m', target: 50 },
        { duration: '5m', target: 50 },
        { duration: '2m', target: 0 },
      ],
      startTime: '1m',
      tags: { test_type: 'load' },
    },
    stress: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 },
        { duration: '3m', target: 100 },
        { duration: '5m', target: 150 },
        { duration: '2m', target: 0 },
      ],
      startTime: '10m',
      tags: { test_type: 'stress' },
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:home}': ['p(95)<500'],
    'http_req_duration{endpoint:trending}': ['p(95)<500'],
    'http_req_duration{endpoint:for-you}': ['p(95)<500'],
    'http_req_duration{endpoint:similar}': ['p(95)<500'],
  },
}

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3001/api/v1'

const SAMPLE_ITEM_IDS = [
  '507f1f77bcf86cd799439011',
  '507f1f77bcf86cd799439012',
  '507f1f77bcf86cd799439013',
  '507f1f77bcf86cd799439014',
  '507f1f77bcf86cd799439015',
]

function getHeaders() {
  return {
    'Content-Type': 'application/json',
    'X-Session-Id': `session-${randomString(16)}`,
  }
}

function getRandomItemId() {
  return SAMPLE_ITEM_IDS[Math.floor(Math.random() * SAMPLE_ITEM_IDS.length)]
}

export default function () {
  const headers = getHeaders()

  // Test home recommendations
  const homeRes = http.get(`${BASE_URL}/recommendations?placement=home`, {
    headers,
    tags: { endpoint: 'home' },
  })
  check(homeRes, {
    'home recommendations status is 200': (r) => r.status === 200,
    'home recommendations has data': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.success !== false
      } catch {
        return false
      }
    },
  })

  sleep(0.5)

  // Test trending recommendations
  const trendingRes = http.get(`${BASE_URL}/recommendations/trending`, {
    headers,
    tags: { endpoint: 'trending' },
  })
  check(trendingRes, {
    'trending recommendations status is 200': (r) => r.status === 200,
    'trending recommendations has data': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.success !== false
      } catch {
        return false
      }
    },
  })

  sleep(0.5)

  // Test for-you recommendations
  const forYouRes = http.get(`${BASE_URL}/recommendations/for-you`, {
    headers,
    tags: { endpoint: 'for-you' },
  })
  check(forYouRes, {
    'for-you recommendations status is 200': (r) => r.status === 200,
    'for-you recommendations has data': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.success !== false
      } catch {
        return false
      }
    },
  })

  sleep(0.5)

  // Test similar item recommendations
  const itemId = getRandomItemId()
  const similarRes = http.get(`${BASE_URL}/recommendations/similar/${itemId}`, {
    headers,
    tags: { endpoint: 'similar' },
  })
  check(similarRes, {
    'similar recommendations status is 200 or 404': (r) => r.status === 200 || r.status === 404,
    'similar recommendations response valid': (r) => {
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
