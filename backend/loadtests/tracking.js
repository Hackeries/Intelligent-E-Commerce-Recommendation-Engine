import http from 'k6/http'
import { check, sleep } from 'k6'
import { randomString } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js'

export const options = {
  scenarios: {
    constant_throughput: {
      executor: 'constant-arrival-rate',
      rate: 200,
      timeUnit: '1m',
      duration: '5m',
      preAllocatedVUs: 20,
      maxVUs: 50,
      tags: { test_type: 'throughput' },
    },
    batch_size_small: {
      executor: 'per-vu-iterations',
      vus: 10,
      iterations: 50,
      startTime: '6m',
      tags: { test_type: 'batch_small', batch_size: '5' },
      env: { BATCH_SIZE: '5' },
    },
    batch_size_medium: {
      executor: 'per-vu-iterations',
      vus: 10,
      iterations: 50,
      startTime: '8m',
      tags: { test_type: 'batch_medium', batch_size: '20' },
      env: { BATCH_SIZE: '20' },
    },
    batch_size_large: {
      executor: 'per-vu-iterations',
      vus: 10,
      iterations: 50,
      startTime: '10m',
      tags: { test_type: 'batch_large', batch_size: '50' },
      env: { BATCH_SIZE: '50' },
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    'http_req_duration{test_type:throughput}': ['p(95)<300'],
    'http_req_duration{test_type:batch_small}': ['p(95)<200'],
    'http_req_duration{test_type:batch_medium}': ['p(95)<300'],
    'http_req_duration{test_type:batch_large}': ['p(95)<500'],
  },
}

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3001/api/v1'

const EVENT_TYPES = ['view', 'click', 'add_to_cart', 'purchase', 'wishlist']
const PRODUCT_IDS = [
  '507f1f77bcf86cd799439011',
  '507f1f77bcf86cd799439012',
  '507f1f77bcf86cd799439013',
  '507f1f77bcf86cd799439014',
  '507f1f77bcf86cd799439015',
  '507f1f77bcf86cd799439016',
  '507f1f77bcf86cd799439017',
  '507f1f77bcf86cd799439018',
]

function getHeaders(sessionId) {
  return {
    'Content-Type': 'application/json',
    'X-Session-Id': sessionId,
  }
}

function generateEvent(sessionId) {
  const eventType = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)]
  const productId = PRODUCT_IDS[Math.floor(Math.random() * PRODUCT_IDS.length)]

  return {
    eventType,
    productId,
    sessionId,
    timestamp: new Date().toISOString(),
    metadata: {
      source: 'load_test',
      placement: ['home', 'category', 'search', 'pdp'][Math.floor(Math.random() * 4)],
    },
  }
}

function generateEventBatch(sessionId, size) {
  const events = []
  for (let i = 0; i < size; i++) {
    events.push(generateEvent(sessionId))
  }
  return events
}

export default function () {
  const sessionId = `session-${randomString(16)}`
  const headers = getHeaders(sessionId)
  const batchSize = parseInt(__ENV.BATCH_SIZE || '10', 10)

  const events = generateEventBatch(sessionId, batchSize)

  const res = http.post(`${BASE_URL}/events`, JSON.stringify({ events }), {
    headers,
  })

  check(res, {
    'events batch status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    'events batch response valid': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.success !== false
      } catch {
        return false
      }
    },
  })

  sleep(0.1)
}

export function singleEvent() {
  const sessionId = `session-${randomString(16)}`
  const headers = getHeaders(sessionId)

  const event = generateEvent(sessionId)

  const res = http.post(`${BASE_URL}/events`, JSON.stringify(event), {
    headers,
  })

  check(res, {
    'single event status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    'single event response valid': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.success !== false
      } catch {
        return false
      }
    },
  })

  sleep(0.05)
}
