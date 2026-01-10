import { motion } from 'framer-motion'
import { Star, ShoppingCart, Heart, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn, formatPrice } from '@/lib/utils'
import { useCartStore } from '@/store/cart'
import { trackingApi, type Product, type RecommendedItem } from '@/lib/api'
import toast from 'react-hot-toast'

interface ProductCardProps {
  product: Product | RecommendedItem
  index?: number
  showScore?: boolean
  recommendationId?: string
  onView?: () => void
}

export function ProductCard({ 
  product, 
  index = 0, 
  showScore = false,
  recommendationId,
  onView,
}: ProductCardProps) {
  const addItem = useCartStore((state) => state.addItem)

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    
    const fullProduct = product as Product
    addItem(fullProduct)
    
    try {
      await trackingApi.trackAddToCart(product._id)
    } catch (error) {
      console.error('Failed to track add to cart:', error)
    }
    
    toast.success('Added to cart!')
  }

  const handleClick = async () => {
    if (onView) onView()
    
    try {
      await trackingApi.trackClick(product._id, 'product_card', recommendationId)
    } catch (error) {
      console.error('Failed to track click:', error)
    }
  }

  const hasDiscount = product.discount && product.discount > 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
    >
      <Link
        to={`/product/${product._id}`}
        onClick={handleClick}
        className="card-hover block group"
      >
        <div className="relative aspect-square overflow-hidden bg-gray-100">
          <img
            src={product.thumbnail || `https://picsum.photos/seed/${product._id}/400/400`}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
            loading="lazy"
          />
          
          {hasDiscount && (
            <div className="absolute top-3 left-3 badge bg-red-500 text-white">
              -{product.discount}%
            </div>
          )}
          
          {showScore && 'score' in product && (
            <div className="absolute top-3 right-3 badge-accent flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              {(product.score * 100).toFixed(0)}%
            </div>
          )}

          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />

          <div className="absolute bottom-3 left-3 right-3 flex gap-2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
            <button
              onClick={handleAddToCart}
              className="flex-1 btn-primary py-2 text-sm"
            >
              <ShoppingCart className="w-4 h-4 mr-1" />
              Add to Cart
            </button>
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                toast.success('Added to wishlist!')
              }}
              className="btn-secondary p-2"
            >
              <Heart className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4">
          <p className="text-xs text-gray-500 mb-1">{product.category}</p>
          
          <h3 className="font-medium text-gray-900 mb-2 line-clamp-2 group-hover:text-primary-600 transition-colors">
            {product.name}
          </h3>

          <div className="flex items-center gap-1 mb-2">
            <div className="flex">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={cn(
                    'w-3.5 h-3.5',
                    star <= Math.round(product.rating.average)
                      ? 'text-yellow-400 fill-yellow-400'
                      : 'text-gray-300'
                  )}
                />
              ))}
            </div>
            <span className="text-xs text-gray-500">
              ({product.rating.count})
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-lg font-bold text-gray-900">
              {formatPrice(product.price)}
            </span>
            {product.originalPrice && (
              <span className="text-sm text-gray-400 line-through">
                {formatPrice(product.originalPrice)}
              </span>
            )}
          </div>
        </div>
      </Link>
    </motion.div>
  )
}

export function ProductCardSkeleton() {
  return (
    <div className="card">
      <div className="aspect-square bg-gray-200 animate-shimmer" />
      <div className="p-4 space-y-3">
        <div className="h-3 w-16 bg-gray-200 rounded animate-shimmer" />
        <div className="h-4 w-full bg-gray-200 rounded animate-shimmer" />
        <div className="h-4 w-2/3 bg-gray-200 rounded animate-shimmer" />
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="w-4 h-4 bg-gray-200 rounded animate-shimmer" />
          ))}
        </div>
        <div className="h-6 w-20 bg-gray-200 rounded animate-shimmer" />
      </div>
    </div>
  )
}
