# 🚀 Intelligent E-Commerce Recommendation Engine

An AI-powered product recommendation system that combines traditional recommendation algorithms with **Google Gemini AI** for intelligent re-ranking and personalized explanations.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-green.svg)
![TypeScript](https://img.shields.io/badge/typescript-5.6-blue.svg)

## ✨ Features

### 🤖 AI-Powered Recommendations
- **Hybrid Algorithm**: Combines collaborative filtering, content-based filtering, and trending analysis
- **Gemini AI Re-ranking**: LLM-powered intelligent re-ordering based on user context
- **Explainable AI**: Natural language explanations for why products are recommended

### 📊 Real-Time Analytics
- User behavior tracking (views, clicks, purchases)
- Real-time trending calculations
- Analytics dashboard with performance metrics

### 🎯 Personalization
- User segment detection
- Category and brand affinity tracking
- Price range preference learning
- Cold-start handling strategies

### ⚡ High Performance
- Redis caching for sub-100ms responses
- Circuit breaker pattern for Gemini API resilience
- Background worker for async processing

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Frontend (React)                         │
│        Product UI │ Tracking SDK │ Analytics Dashboard       │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Backend (Express API)                     │
│    Auth │ Products │ Recommendations │ Tracking │ Analytics │
└─────────────────────────────────────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
    ┌──────────┐       ┌──────────┐       ┌──────────────┐
    │ MongoDB  │       │  Redis   │       │  Gemini API  │
    │ (Data)   │       │ (Cache)  │       │    (AI)      │
    └──────────┘       └──────────┘       └──────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Node.js >= 18.0.0
- MongoDB
- Redis (optional, for caching)
- Google Gemini API key

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/Intelligent-E-Commerce-Recommendation-Engine.git
cd Intelligent-E-Commerce-Recommendation-Engine

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### Configuration

Create `.env` file in the backend directory:

```env
# Server
NODE_ENV=development
PORT=3001
API_VERSION=v1

# Database
MONGODB_URI=mongodb://localhost:27017/ecommerce_recs

# Redis (optional)
REDIS_URL=redis://localhost:6379

# Google Gemini AI
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-1.5-flash

# Security
JWT_SECRET=your_super_secret_jwt_key
CORS_ORIGIN=http://localhost:5173

# Features
ENABLE_GEMINI_RERANK=true
ENABLE_EXPLANATIONS=true
```

### Running the Application

```bash
# Terminal 1: Start MongoDB
mongod

# Terminal 2: Start Redis (optional)
redis-server

# Terminal 3: Start Backend
cd backend
npm run seed  # Seed database with sample data
npm run dev

# Terminal 4: Start Frontend
cd frontend
npm run dev
```

**CREDENTIALS**
Email: demo@example.com
Password: demo123

Access the application:
- **Frontend**: http://localhost:5173
- **API**: http://localhost:3001/api/v1
- **API Docs**: http://localhost:3001/api-docs

## 📚 API Endpoints

### Recommendations

| Endpoint | Description |
|----------|-------------|
| `GET /recommendations` | Get personalized recommendations |
| `GET /recommendations/home` | Home page recommendation bundle |
| `GET /recommendations/trending` | Trending products |
| `GET /recommendations/for-you` | Personalized picks |
| `GET /recommendations/similar/:id` | Similar products |

### Event Tracking

| Endpoint | Description |
|----------|-------------|
| `POST /events` | Batch event tracking |
| `POST /events/view` | Track product view |
| `POST /events/click` | Track click |
| `POST /events/add-to-cart` | Track add to cart |
| `POST /events/purchase` | Track purchase |

### Products

| Endpoint | Description |
|----------|-------------|
| `GET /products` | List products with filters |
| `GET /products/:id` | Get product details |
| `GET /products/search` | Search products |
| `GET /products/categories` | Get all categories |

Full API documentation available at `/api-docs` when the server is running.

## 🧪 Testing

```bash
# Backend unit tests
cd backend
npm test

# Load tests (requires k6)
k6 run loadtests/recommendations.js
k6 run loadtests/full-scenario.js
```

## 📈 Performance

| Metric | Target | Actual |
|--------|--------|--------|
| p50 Latency | < 100ms | ~80ms |
| p95 Latency | < 500ms | ~250ms |
| Cache Hit Rate | > 70% | ~75% |
| Gemini Success | > 95% | ~97% |

## 🔧 Technology Stack

### Backend
- **Runtime**: Node.js 18+
- **Framework**: Express.js
- **Language**: TypeScript
- **Database**: MongoDB with Mongoose
- **Cache**: Redis (ioredis)
- **AI**: Google Gemini API
- **Auth**: JWT + bcrypt
- **Docs**: Swagger/OpenAPI

### Frontend
- **Framework**: React 18
- **Build**: Vite
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **State**: Zustand + React Query
- **Charts**: Recharts
- **Animation**: Framer Motion

## 📖 Documentation

See [DOCUMENTATION.md](./DOCUMENTATION.md) for detailed technical documentation including:

- Database schema design
- Recommendation algorithm flow
- Gemini AI integration details
- Caching strategy
- Deployment guide

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [Google Gemini](https://ai.google.dev/) for AI capabilities
- [MongoDB](https://www.mongodb.com/) for database
- [Redis](https://redis.io/) for caching
- [Tailwind CSS](https://tailwindcss.com/) for styling
