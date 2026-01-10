import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ShoppingCart, 
  Trash2, 
  Minus, 
  Plus, 
  ArrowRight,
  ShoppingBag,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { RecommendationSection } from '@/components/ui/RecommendationSection'
import { useCartStore, type CartItem } from '@/store/cart'
import { formatPrice } from '@/lib/utils'

export function CartPage() {
  const { items, removeItem, updateQuantity, clearCart, getTotal } = useCartStore()

  const subtotal = getTotal()
  const shipping = subtotal > 50 ? 0 : 5.99
  const tax = subtotal * 0.08
  const total = subtotal + shipping + tax

  const handleRemove = (productId: string, productName: string) => {
    removeItem(productId)
    toast.success(`Removed ${productName} from cart`)
  }

  if (items.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center py-16">
          <div className="w-24 h-24 mx-auto mb-6 bg-gray-100 rounded-full flex items-center justify-center">
            <ShoppingBag className="w-10 h-10 text-gray-400" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Your cart is empty</h2>
          <p className="text-gray-500 mb-8">Looks like you haven't added anything yet</p>
          <Link to="/products" className="btn-primary">
            Start Shopping
          </Link>
        </div>

        <RecommendationSection
          title="Recommended for You"
          subtitle="Based on your browsing history"
          type="for-you"
          limit={6}
        />
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl gradient-bg flex items-center justify-center">
            <ShoppingCart className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Shopping Cart</h1>
            <p className="text-gray-500">{items.length} item{items.length !== 1 ? 's' : ''}</p>
          </div>
        </div>

        <button
          onClick={() => {
            clearCart()
            toast.success('Cart cleared')
          }}
          className="text-sm text-red-600 hover:text-red-700 font-medium"
        >
          Clear Cart
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <AnimatePresence>
            {items.map((item: CartItem) => (
              <motion.div
                key={item.product._id}
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -100 }}
                className="bg-white rounded-2xl border border-gray-100 p-4 flex gap-4"
              >
                <Link
                  to={`/product/${item.product._id}`}
                  className="flex-shrink-0 w-24 h-24 md:w-32 md:h-32 rounded-xl overflow-hidden bg-gray-100"
                >
                  <img
                    src={item.product.thumbnail || `https://picsum.photos/seed/${item.product._id}/200/200`}
                    alt={item.product.name}
                    className="w-full h-full object-cover hover:scale-105 transition-transform"
                  />
                </Link>

                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-4">
                    <div>
                      <p className="text-xs text-gray-500">{item.product.category}</p>
                      <Link
                        to={`/product/${item.product._id}`}
                        className="font-medium text-gray-900 hover:text-primary-600 line-clamp-2"
                      >
                        {item.product.name}
                      </Link>
                    </div>
                    <button
                      onClick={() => handleRemove(item.product._id, item.product.name)}
                      className="text-gray-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex items-center border border-gray-200 rounded-lg">
                      <button
                        onClick={() => updateQuantity(item.product._id, item.quantity - 1)}
                        className="p-2 text-gray-600 hover:text-gray-900 transition-colors"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-center font-medium text-sm">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(item.product._id, item.quantity + 1)}
                        className="p-2 text-gray-600 hover:text-gray-900 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="font-bold text-gray-900">
                        {formatPrice(item.product.price * item.quantity)}
                      </p>
                      {item.quantity > 1 && (
                        <p className="text-xs text-gray-500">
                          {formatPrice(item.product.price)} each
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl border border-gray-100 p-6 sticky top-24">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Order Summary</h2>

            <div className="space-y-3 mb-6">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Shipping</span>
                <span>{shipping === 0 ? 'Free' : formatPrice(shipping)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Tax</span>
                <span>{formatPrice(tax)}</span>
              </div>
              {subtotal < 50 && (
                <p className="text-xs text-gray-500">
                  Add {formatPrice(50 - subtotal)} more for free shipping!
                </p>
              )}
            </div>

            <div className="border-t border-gray-100 pt-4 mb-6">
              <div className="flex justify-between">
                <span className="text-lg font-bold text-gray-900">Total</span>
                <span className="text-lg font-bold text-gray-900">{formatPrice(total)}</span>
              </div>
            </div>

            <button
              onClick={() => toast.success('Checkout coming soon!')}
              className="w-full btn-primary py-4 text-lg mb-4"
            >
              Checkout
              <ArrowRight className="w-5 h-5 ml-2" />
            </button>

            <Link
              to="/products"
              className="block text-center text-sm text-gray-600 hover:text-gray-900"
            >
              Continue Shopping
            </Link>

            <div className="mt-6 pt-6 border-t border-gray-100">
              <p className="text-xs text-gray-500 text-center">
                🔒 Secure checkout powered by industry-standard encryption
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-16">
        <RecommendationSection
          title="You Might Also Like"
          subtitle="Complete your order with these items"
          type="trending"
          limit={6}
          showExplanation={false}
        />
      </div>
    </div>
  )
}
