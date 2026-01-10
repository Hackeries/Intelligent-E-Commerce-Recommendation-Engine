import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  BarChart3,
  Users,
  Package,
  DollarSign,
  Zap,
  Clock,
  Database,
  Sparkles,
  TrendingUp,
  Activity,
} from 'lucide-react'
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { analyticsApi, type DashboardMetrics } from '@/lib/api'
import { cn, formatNumber, formatPercentage } from '@/lib/utils'

const COLORS = ['#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e']

function StatCard({
  title,
  value,
  icon: Icon,
  change,
  color = 'primary',
}: {
  title: string
  value: string | number
  icon: React.ElementType
  change?: number
  color?: 'primary' | 'green' | 'orange' | 'purple'
}) {
  const colorClasses = {
    primary: 'from-primary-500 to-primary-600',
    green: 'from-green-500 to-emerald-600',
    orange: 'from-orange-500 to-amber-600',
    purple: 'from-purple-500 to-violet-600',
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl border border-gray-100 p-6"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-gray-500 mb-1">{title}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
          {change !== undefined && (
            <p className={cn(
              'text-sm mt-1',
              change >= 0 ? 'text-green-600' : 'text-red-600'
            )}>
              {change >= 0 ? '+' : ''}{change}% vs last period
            </p>
          )}
        </div>
        <div className={cn(
          'w-12 h-12 rounded-xl bg-gradient-to-r flex items-center justify-center',
          colorClasses[color]
        )}>
          <Icon className="w-6 h-6 text-white" />
        </div>
      </div>
    </motion.div>
  )
}

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string
  value: string | number
  subtitle?: string
  icon: React.ElementType
}) {
  return (
    <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl">
      <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center shadow-sm">
        <Icon className="w-5 h-5 text-primary-600" />
      </div>
      <div>
        <p className="text-sm text-gray-500">{title}</p>
        <p className="text-lg font-bold text-gray-900">{value}</p>
        {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: analyticsApi.getDashboard,
    refetchInterval: 30000,
  })

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="animate-pulse space-y-8">
          <div className="h-8 w-48 bg-gray-200 rounded" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 bg-gray-200 rounded-2xl" />
            ))}
          </div>
          <div className="grid lg:grid-cols-2 gap-8">
            <div className="h-80 bg-gray-200 rounded-2xl" />
            <div className="h-80 bg-gray-200 rounded-2xl" />
          </div>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <BarChart3 className="w-16 h-16 mx-auto mb-4 text-gray-300" />
        <h2 className="text-xl font-bold text-gray-900 mb-2">Unable to load dashboard</h2>
        <p className="text-gray-500">Please try again later</p>
      </div>
    )
  }

  const algorithmData = Object.entries(data.recommendations.algorithmDistribution || {}).map(
    ([name, value]) => ({ name, value: value as number })
  )

  const eventData = data.events.topEventTypes?.map((event) => ({
    name: event.type,
    count: event.count,
  })) || []

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl gradient-bg flex items-center justify-center">
          <BarChart3 className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics Dashboard</h1>
          <p className="text-gray-500">Real-time recommendation engine metrics</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Total Users"
          value={formatNumber(data.overview.totalUsers)}
          icon={Users}
          color="primary"
        />
        <StatCard
          title="Active Users (24h)"
          value={formatNumber(data.overview.activeUsers24h)}
          icon={Activity}
          color="green"
        />
        <StatCard
          title="Total Products"
          value={formatNumber(data.overview.totalProducts)}
          icon={Package}
          color="orange"
        />
        <StatCard
          title="Total Revenue"
          value={`$${formatNumber(data.overview.totalRevenue)}`}
          icon={DollarSign}
          color="purple"
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-8 mb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl border border-gray-100 p-6"
        >
          <div className="flex items-center gap-3 mb-6">
            <Sparkles className="w-5 h-5 text-primary-600" />
            <h2 className="text-lg font-bold text-gray-900">Recommendation Metrics</h2>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <MetricCard
              title="Total Requests"
              value={formatNumber(data.recommendations.totalRequests)}
              icon={Zap}
            />
            <MetricCard
              title="Avg Latency"
              value={`${data.recommendations.averageLatencyMs.toFixed(0)}ms`}
              subtitle={`P95: ${data.recommendations.p95LatencyMs.toFixed(0)}ms`}
              icon={Clock}
            />
            <MetricCard
              title="Cache Hit Rate"
              value={formatPercentage(data.recommendations.cacheHitRate)}
              icon={Database}
            />
            <MetricCard
              title="Gemini Usage"
              value={formatPercentage(data.recommendations.geminiUsageRate)}
              icon={Sparkles}
            />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white rounded-2xl border border-gray-100 p-6"
        >
          <div className="flex items-center gap-3 mb-6">
            <TrendingUp className="w-5 h-5 text-primary-600" />
            <h2 className="text-lg font-bold text-gray-900">Algorithm Distribution</h2>
          </div>

          {algorithmData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={algorithmData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {algorithmData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-48 flex items-center justify-center text-gray-400">
              No algorithm data available
            </div>
          )}
        </motion.div>
      </div>

      <div className="grid lg:grid-cols-2 gap-8 mb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white rounded-2xl border border-gray-100 p-6"
        >
          <div className="flex items-center gap-3 mb-6">
            <Activity className="w-5 h-5 text-primary-600" />
            <h2 className="text-lg font-bold text-gray-900">Event Activity</h2>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="p-4 bg-primary-50 rounded-xl">
              <p className="text-sm text-primary-600">Events (24h)</p>
              <p className="text-2xl font-bold text-primary-700">
                {formatNumber(data.events.totalEvents24h)}
              </p>
            </div>
            <div className="p-4 bg-accent-50 rounded-xl">
              <p className="text-sm text-accent-600">Events/min</p>
              <p className="text-2xl font-bold text-accent-700">
                {data.events.eventsPerMinute.toFixed(1)}
              </p>
            </div>
          </div>

          {eventData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={eventData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-48 flex items-center justify-center text-gray-400">
              No event data available
            </div>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white rounded-2xl border border-gray-100 p-6"
        >
          <div className="flex items-center gap-3 mb-6">
            <TrendingUp className="w-5 h-5 text-primary-600" />
            <h2 className="text-lg font-bold text-gray-900">Trending Products</h2>
          </div>

          <div className="space-y-3">
            {data.trending.products?.slice(0, 5).map((product, index) => (
              <div
                key={product.id}
                className="flex items-center gap-4 p-3 bg-gray-50 rounded-xl"
              >
                <span className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold',
                  index === 0 ? 'bg-yellow-100 text-yellow-700' :
                  index === 1 ? 'bg-gray-200 text-gray-700' :
                  index === 2 ? 'bg-orange-100 text-orange-700' :
                  'bg-gray-100 text-gray-600'
                )}>
                  {index + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 truncate">{product.name}</p>
                  <p className="text-sm text-gray-500">Score: {product.score.toFixed(2)}</p>
                </div>
              </div>
            )) || (
              <div className="py-8 text-center text-gray-400">
                No trending data available
              </div>
            )}
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="bg-gradient-to-r from-primary-600 to-accent-600 rounded-2xl p-8 text-white"
      >
        <div className="flex items-center gap-3 mb-4">
          <Sparkles className="w-6 h-6" />
          <h2 className="text-xl font-bold">Powered by Google Gemini AI</h2>
        </div>
        <p className="text-white/80 max-w-2xl">
          This recommendation engine leverages Google Gemini's advanced AI capabilities 
          to provide personalized product suggestions. The system combines collaborative 
          filtering, content-based algorithms, and AI-powered reranking for optimal results.
        </p>
      </motion.div>
    </div>
  )
}
