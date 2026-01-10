import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Sparkles, TrendingUp, User, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProductCard, ProductCardSkeleton } from './ProductCard'
import { recommendationsApi, type RecommendedItem } from '@/lib/api'
import { cn } from '@/lib/utils'

interface RecommendationSectionProps {
  title: string
  subtitle?: string
  type: 'trending' | 'personalized' | 'similar' | 'for-you'
  category?: string
  seedItemId?: string
  limit?: number
  showExplanation?: boolean
  className?: string
}

const sectionIcons = {
  trending: TrendingUp,
  personalized: User,
  similar: Sparkles,
  'for-you': Sparkles,
}

export function RecommendationSection({
  title,
  subtitle,
  type,
  category,
  seedItemId,
  limit = 6,
  showExplanation = true,
  className,
}: RecommendationSectionProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['recommendations', type, category, seedItemId, limit],
    queryFn: async () => {
      switch (type) {
        case 'trending':
          return recommendationsApi.getTrending(category, limit)
        case 'similar':
          if (!seedItemId) throw new Error('seedItemId required for similar')
          return recommendationsApi.getSimilar(seedItemId, limit)
        case 'for-you':
        case 'personalized':
          return recommendationsApi.getForYou(limit)
        default:
          return recommendationsApi.getTrending(category, limit)
      }
    },
    staleTime: 1000 * 60 * 2,
  })

  const Icon = sectionIcons[type]

  if (error) {
    return null
  }

  return (
    <section className={cn('py-8', className)}>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl gradient-bg flex items-center justify-center">
            <Icon className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">{title}</h2>
            {subtitle && (
              <p className="text-sm text-gray-500">{subtitle}</p>
            )}
          </div>
        </div>
        
        <Link
          to="/products"
          className="flex items-center gap-1 text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
        >
          View All
          <ChevronRight className="w-4 h-4" />
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {Array.from({ length: limit }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {data?.slice(0, limit).map((item: RecommendedItem, index: number) => (
              <ProductCard
                key={item._id}
                product={item}
                index={index}
                showScore={type === 'personalized' || type === 'for-you'}
              />
            ))}
          </div>

          {showExplanation && (type === 'personalized' || type === 'for-you') && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="mt-4 p-4 bg-gradient-to-r from-primary-50 to-accent-50 rounded-xl border border-primary-100"
            >
              <div className="flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-primary-600 mt-0.5" />
                <div>
                  <p className="font-medium text-gray-900 mb-1">AI-Powered Recommendations</p>
                  <p className="text-sm text-gray-600">
                    These products are selected based on your browsing history, 
                    preferences, and powered by Google Gemini AI for the most relevant suggestions.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </>
      )}
    </section>
  )
}

export function HomeRecommendations() {
  const { data, isLoading } = useQuery({
    queryKey: ['home-recommendations'],
    queryFn: recommendationsApi.getHome,
    staleTime: 1000 * 60 * 2,
  })

  if (isLoading) {
    return (
      <div className="space-y-12">
        {[1, 2, 3].map((i) => (
          <div key={i} className="py-8">
            <div className="h-8 w-48 bg-gray-200 rounded animate-shimmer mb-6" />
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {Array.from({ length: 6 }).map((_, j) => (
                <ProductCardSkeleton key={j} />
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {data?.trending && data.trending.length > 0 && (
        <section className="py-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">Trending Now</h2>
                <p className="text-sm text-gray-500">Hot products people are buying</p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {data.trending.slice(0, 6).map((item: RecommendedItem, index: number) => (
              <ProductCard key={item._id} product={item} index={index} />
            ))}
          </div>
        </section>
      )}

      {data?.personalized && (
        <section className="py-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl gradient-bg flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {data.personalized.isPersonalized ? 'Recommended for You' : 'Popular Products'}
                </h2>
                <p className="text-sm text-gray-500">
                  {data.personalized.isPersonalized 
                    ? 'Personalized picks based on your preferences'
                    : 'Sign in for personalized recommendations'}
                </p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {data.personalized.items.slice(0, 6).map((item: RecommendedItem, index: number) => (
              <ProductCard 
                key={item._id} 
                product={item} 
                index={index}
                showScore={data.personalized.isPersonalized}
              />
            ))}
          </div>
          
          {data.personalized.isPersonalized && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="mt-4 p-4 bg-gradient-to-r from-primary-50 to-accent-50 rounded-xl border border-primary-100"
            >
              <div className="flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-primary-600 mt-0.5" />
                <div>
                  <p className="font-medium text-gray-900 mb-1">Powered by Google Gemini AI</p>
                  <p className="text-sm text-gray-600">
                    Our AI analyzes your browsing patterns, purchase history, and preferences 
                    to curate the perfect product selection just for you.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </section>
      )}
    </div>
  )
}
