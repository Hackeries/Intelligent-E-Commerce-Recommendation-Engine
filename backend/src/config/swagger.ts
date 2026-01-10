import swaggerJsdoc from 'swagger-jsdoc'
import { config } from './index.js'

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Intelligent E-Commerce Recommendation Engine API',
      version: '1.0.0',
      description: `
# Overview

AI-powered e-commerce recommendation engine with Google Gemini integration.

## Features

- **Personalized Recommendations**: AI-driven product suggestions based on user behavior
- **Real-time Tracking**: User behavior tracking for views, clicks, purchases
- **Gemini AI Integration**: LLM-powered re-ranking and explanations
- **A/B Testing**: Built-in support for algorithm comparison
- **Analytics Dashboard**: Comprehensive metrics and insights

## Authentication

The API uses JWT tokens for authentication. Include the token in the Authorization header:

\`\`\`
Authorization: Bearer <token>
\`\`\`

## Rate Limiting

- Global: 100 requests per 15 minutes
- Recommendations: 60 requests per minute
- Events: 200 requests per minute
- Search: 30 requests per minute

## Response Format

All responses follow this format:

\`\`\`json
{
  "success": true,
  "data": { ... }
}
\`\`\`

Error responses:

\`\`\`json
{
  "success": false,
  "error": {
    "message": "Error description",
    "code": "ERROR_CODE"
  }
}
\`\`\`
      `,
      contact: {
        name: 'API Support',
        email: 'support@example.com',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: `http://localhost:${config.port}/api/${config.apiVersion}`,
        description: 'Development server',
      },
      {
        url: `https://api.example.com/api/${config.apiVersion}`,
        description: 'Production server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'token',
        },
      },
      schemas: {
        Product: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            sku: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            category: { type: 'string' },
            price: { type: 'number' },
            originalPrice: { type: 'number' },
            discount: { type: 'number' },
            images: { type: 'array', items: { type: 'string' } },
            thumbnail: { type: 'string' },
            rating: {
              type: 'object',
              properties: {
                average: { type: 'number' },
                count: { type: 'number' },
              },
            },
            inventory: {
              type: 'object',
              properties: {
                available: { type: 'number' },
              },
            },
          },
        },
        RecommendedItem: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            name: { type: 'string' },
            category: { type: 'string' },
            price: { type: 'number' },
            thumbnail: { type: 'string' },
            rating: {
              type: 'object',
              properties: {
                average: { type: 'number' },
                count: { type: 'number' },
              },
            },
            score: { type: 'number' },
          },
        },
        RecommendationResponse: {
          type: 'object',
          properties: {
            placement: { type: 'string' },
            algorithm: { type: 'string' },
            geminiUsed: { type: 'boolean' },
            items: {
              type: 'array',
              items: { $ref: '#/components/schemas/RecommendedItem' },
            },
            explanation: { type: 'string' },
            metadata: {
              type: 'object',
              properties: {
                candidateCount: { type: 'number' },
                latencyMs: { type: 'number' },
                cacheHit: { type: 'boolean' },
              },
            },
            recommendationId: { type: 'string' },
          },
        },
        Event: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              enum: ['view', 'click', 'add_to_cart', 'purchase', 'view_time', 'search'],
            },
            itemId: { type: 'string' },
            category: { type: 'string' },
            ts: { type: 'string', format: 'date-time' },
            context: {
              type: 'object',
              properties: {
                placement: { type: 'string' },
                referrer: { type: 'string' },
                durationMs: { type: 'number' },
                recommendationId: { type: 'string' },
              },
            },
          },
        },
        User: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            email: { type: 'string', format: 'email' },
            name: { type: 'string' },
            preferences: {
              type: 'object',
              properties: {
                favoriteCategories: { type: 'array', items: { type: 'string' } },
                priceSensitivity: { type: 'string', enum: ['low', 'medium', 'high'] },
              },
            },
            segments: { type: 'array', items: { type: 'string' } },
          },
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: {
              type: 'object',
              properties: {
                message: { type: 'string' },
                code: { type: 'string' },
              },
            },
          },
        },
      },
    },
    tags: [
      { name: 'Authentication', description: 'User authentication endpoints' },
      { name: 'Products', description: 'Product catalog endpoints' },
      { name: 'Recommendations', description: 'AI-powered recommendation endpoints' },
      { name: 'Tracking', description: 'User behavior tracking endpoints' },
      { name: 'Admin', description: 'Admin and analytics endpoints' },
    ],
  },
  apis: ['./src/routes/*.ts'],
}

export const swaggerSpec = swaggerJsdoc(options)
