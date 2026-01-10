import mongoose from 'mongoose'
import { config } from '../config/index.js'
import { connectDatabase } from '../config/database.js'
import { User, Product, Event, UserFeatures, ItemAssociation, Order } from '../models/index.js'
import { logger } from '../utils/logger.js'

const categories = [
  'Electronics',
  'Fashion',
  'Home & Garden',
  'Sports & Outdoors',
  'Books',
  'Beauty & Health',
  'Toys & Games',
  'Automotive',
  'Jewelry',
  'Food & Beverages',
]

const brands = [
  'TechPro', 'StyleMax', 'HomeEssentials', 'SportElite', 'BookWorld',
  'GlowUp', 'PlayTime', 'AutoParts', 'LuxGems', 'FreshBite',
  'InnovateTech', 'UrbanStyle', 'CozyHome', 'ActiveLife', 'ReadMore',
]

const productTemplates = [
  { category: 'Electronics', items: [
    { name: 'Wireless Bluetooth Headphones', price: 79.99, tags: ['audio', 'wireless', 'bluetooth'] },
    { name: 'Smart Watch Pro', price: 299.99, tags: ['wearable', 'fitness', 'smart'] },
    { name: '4K Ultra HD Monitor 27"', price: 449.99, tags: ['display', 'gaming', '4k'] },
    { name: 'Mechanical Gaming Keyboard', price: 129.99, tags: ['gaming', 'rgb', 'mechanical'] },
    { name: 'Portable Power Bank 20000mAh', price: 49.99, tags: ['charging', 'portable', 'travel'] },
    { name: 'Wireless Earbuds Pro', price: 159.99, tags: ['audio', 'wireless', 'noise-cancelling'] },
    { name: 'USB-C Hub Multiport Adapter', price: 59.99, tags: ['accessories', 'usb-c', 'hub'] },
    { name: 'Smart Home Security Camera', price: 89.99, tags: ['security', 'smart-home', 'wifi'] },
    { name: 'Laptop Stand Aluminum', price: 39.99, tags: ['accessories', 'ergonomic', 'laptop'] },
    { name: 'Gaming Mouse RGB', price: 69.99, tags: ['gaming', 'rgb', 'precision'] },
  ]},
  { category: 'Fashion', items: [
    { name: 'Classic Leather Jacket', price: 199.99, tags: ['outerwear', 'leather', 'classic'] },
    { name: 'Slim Fit Denim Jeans', price: 59.99, tags: ['denim', 'casual', 'slim-fit'] },
    { name: 'Running Sneakers Pro', price: 129.99, tags: ['footwear', 'running', 'athletic'] },
    { name: 'Cotton Crew Neck T-Shirt', price: 24.99, tags: ['basics', 'cotton', 'casual'] },
    { name: 'Wool Blend Sweater', price: 89.99, tags: ['knitwear', 'wool', 'warm'] },
    { name: 'Formal Dress Shirt', price: 69.99, tags: ['formal', 'office', 'dress'] },
    { name: 'Canvas Backpack', price: 49.99, tags: ['bags', 'casual', 'canvas'] },
    { name: 'Aviator Sunglasses', price: 79.99, tags: ['accessories', 'eyewear', 'summer'] },
    { name: 'Leather Belt Premium', price: 45.99, tags: ['accessories', 'leather', 'formal'] },
    { name: 'Athletic Hoodie', price: 54.99, tags: ['casual', 'athletic', 'comfortable'] },
  ]},
  { category: 'Home & Garden', items: [
    { name: 'Robot Vacuum Cleaner', price: 349.99, tags: ['cleaning', 'smart', 'robot'] },
    { name: 'Memory Foam Pillow Set', price: 59.99, tags: ['bedding', 'comfort', 'sleep'] },
    { name: 'Air Purifier HEPA', price: 199.99, tags: ['air-quality', 'health', 'filter'] },
    { name: 'LED Desk Lamp Adjustable', price: 45.99, tags: ['lighting', 'office', 'led'] },
    { name: 'Indoor Plant Pot Set', price: 34.99, tags: ['decor', 'plants', 'ceramic'] },
    { name: 'Cordless Stick Vacuum', price: 279.99, tags: ['cleaning', 'cordless', 'lightweight'] },
    { name: 'Smart Thermostat', price: 179.99, tags: ['smart-home', 'climate', 'energy'] },
    { name: 'Kitchen Knife Set 8pc', price: 129.99, tags: ['kitchen', 'cooking', 'stainless'] },
    { name: 'Luxury Bath Towel Set', price: 49.99, tags: ['bathroom', 'cotton', 'soft'] },
    { name: 'Outdoor String Lights', price: 29.99, tags: ['outdoor', 'lighting', 'patio'] },
  ]},
  { category: 'Sports & Outdoors', items: [
    { name: 'Yoga Mat Premium', price: 39.99, tags: ['yoga', 'fitness', 'exercise'] },
    { name: 'Resistance Bands Set', price: 24.99, tags: ['fitness', 'training', 'home-gym'] },
    { name: 'Hiking Backpack 40L', price: 89.99, tags: ['hiking', 'outdoor', 'travel'] },
    { name: 'Fitness Tracker Watch', price: 79.99, tags: ['fitness', 'tracking', 'health'] },
    { name: 'Camping Tent 4-Person', price: 149.99, tags: ['camping', 'outdoor', 'shelter'] },
    { name: 'Dumbbell Set Adjustable', price: 199.99, tags: ['weights', 'strength', 'home-gym'] },
    { name: 'Running Hydration Belt', price: 29.99, tags: ['running', 'hydration', 'accessories'] },
    { name: 'Bicycle Helmet Adult', price: 59.99, tags: ['cycling', 'safety', 'protection'] },
    { name: 'Foam Roller Massage', price: 34.99, tags: ['recovery', 'massage', 'fitness'] },
    { name: 'Sports Water Bottle 32oz', price: 19.99, tags: ['hydration', 'sports', 'reusable'] },
  ]},
  { category: 'Beauty & Health', items: [
    { name: 'Vitamin C Serum', price: 29.99, tags: ['skincare', 'anti-aging', 'brightening'] },
    { name: 'Electric Toothbrush Pro', price: 89.99, tags: ['dental', 'electric', 'oral-care'] },
    { name: 'Hair Dryer Professional', price: 79.99, tags: ['hair', 'styling', 'professional'] },
    { name: 'Organic Face Moisturizer', price: 39.99, tags: ['skincare', 'organic', 'hydrating'] },
    { name: 'Massage Gun Deep Tissue', price: 149.99, tags: ['massage', 'recovery', 'muscle'] },
    { name: 'Essential Oil Diffuser', price: 34.99, tags: ['aromatherapy', 'wellness', 'relaxation'] },
    { name: 'Multivitamin Daily 90ct', price: 24.99, tags: ['supplements', 'health', 'daily'] },
    { name: 'Makeup Brush Set 12pc', price: 29.99, tags: ['makeup', 'brushes', 'beauty'] },
    { name: 'Teeth Whitening Kit', price: 49.99, tags: ['dental', 'whitening', 'smile'] },
    { name: 'Nail Polish Set 6pc', price: 19.99, tags: ['nails', 'polish', 'color'] },
  ]},
]

const generateSKU = (): string => {
  return `SKU-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`
}

const generateProducts = (): Partial<typeof Product.prototype>[] => {
  const products: Partial<typeof Product.prototype>[] = []

  for (const template of productTemplates) {
    for (const item of template.items) {
      const brand = brands[Math.floor(Math.random() * brands.length)]
      const hasDiscount = Math.random() > 0.7
      const discount = hasDiscount ? Math.floor(Math.random() * 30) + 10 : 0
      const originalPrice = hasDiscount ? item.price / (1 - discount / 100) : undefined

      products.push({
        sku: generateSKU(),
        name: item.name,
        description: `Premium quality ${item.name.toLowerCase()}. ${brand} brings you the best in ${template.category.toLowerCase()} with this exceptional product. Features include superior build quality, innovative design, and outstanding performance.`,
        shortDescription: `High-quality ${item.name.toLowerCase()} from ${brand}.`,
        category: template.category,
        tags: [...item.tags, brand.toLowerCase()],
        price: item.price,
        originalPrice,
        discount,
        images: [
          `https://picsum.photos/seed/${item.name.replace(/\s+/g, '')}/400/400`,
          `https://picsum.photos/seed/${item.name.replace(/\s+/g, '')}2/400/400`,
        ],
        thumbnail: `https://picsum.photos/seed/${item.name.replace(/\s+/g, '')}/200/200`,
        attributes: {
          brand,
          color: ['Black', 'White', 'Silver', 'Blue', 'Red'][Math.floor(Math.random() * 5)],
          material: ['Premium', 'Standard', 'Professional'][Math.floor(Math.random() * 3)],
        },
        inventory: {
          available: Math.floor(Math.random() * 100) + 10,
          reserved: 0,
          sold: Math.floor(Math.random() * 500),
        },
        rating: {
          average: Math.round((3.5 + Math.random() * 1.5) * 10) / 10,
          count: Math.floor(Math.random() * 500) + 10,
        },
        isFeatured: Math.random() > 0.8,
        isActive: true,
        viewCount: Math.floor(Math.random() * 10000),
        purchaseCount: Math.floor(Math.random() * 1000),
      })
    }
  }

  return products
}

const generateUsers = (count: number): Partial<typeof User.prototype>[] => {
  const users: Partial<typeof User.prototype>[] = []

  for (let i = 0; i < count; i++) {
    const favoriteCategories = categories
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.floor(Math.random() * 3) + 1)

    users.push({
      email: `user${i + 1}@example.com`,
      password: 'password123',
      name: `Test User ${i + 1}`,
      preferences: {
        favoriteCategories,
        priceSensitivity: ['low', 'medium', 'high'][Math.floor(Math.random() * 3)] as 'low' | 'medium' | 'high',
      },
      segments: ['new_user'],
      lastActiveAt: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
      isActive: true,
    })
  }

  return users
}

const generateEvents = (
  users: typeof User.prototype[],
  products: typeof Product.prototype[],
  eventsPerUser: number
): Partial<typeof Event.prototype>[] => {
  const events: Partial<typeof Event.prototype>[] = []
  const eventTypes = ['view', 'click', 'add_to_cart', 'purchase', 'view_time'] as const
  const placements = ['home', 'pdp', 'plp', 'search_results', 'recommendations'] as const

  for (const user of users) {
    for (let i = 0; i < eventsPerUser; i++) {
      const product = products[Math.floor(Math.random() * products.length)]
      const eventType = eventTypes[Math.floor(Math.random() * eventTypes.length)]
      const placement = placements[Math.floor(Math.random() * placements.length)]

      events.push({
        userId: user._id,
        sessionId: `sess_${user._id}_${Math.floor(i / 10)}`,
        type: eventType,
        itemId: product._id,
        category: product.category,
        ts: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
        context: {
          placement,
          durationMs: eventType === 'view_time' ? Math.floor(Math.random() * 60000) + 5000 : undefined,
        },
        processed: false,
      })
    }
  }

  return events
}

const seed = async () => {
  logger.info('Starting database seed...')

  await connectDatabase()

  logger.info('Clearing existing data...')
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Event.deleteMany({}),
    UserFeatures.deleteMany({}),
    ItemAssociation.deleteMany({}),
    Order.deleteMany({}),
  ])

  logger.info('Creating products...')
  const productData = generateProducts()
  const products = await Product.insertMany(productData)
  logger.info(`Created ${products.length} products`)

  logger.info('Creating users...')
  const userData = generateUsers(20)
  const users = await User.insertMany(userData)
  logger.info(`Created ${users.length} users`)

  logger.info('Creating demo user...')
  await User.create({
    email: 'demo@example.com',
    password: 'demo123',
    name: 'Demo User',
    preferences: {
      favoriteCategories: ['Electronics', 'Fashion'],
      priceSensitivity: 'medium',
    },
    segments: ['tech_enthusiast', 'regular_buyer'],
    lastActiveAt: new Date(),
    isActive: true,
  })

  logger.info('Creating events...')
  const eventData = generateEvents(users, products, 50)
  await Event.insertMany(eventData)
  logger.info(`Created ${eventData.length} events`)

  logger.info('Creating item associations...')
  const associations: Partial<typeof ItemAssociation.prototype>[] = []
  
  for (const product of products.slice(0, 30)) {
    const relatedProducts = products
      .filter(p => p._id.toString() !== product._id.toString())
      .sort(() => Math.random() - 0.5)
      .slice(0, 10)

    associations.push({
      itemId: product._id,
      category: product.category,
      associations: relatedProducts.map(rp => ({
        relatedItemId: rp._id,
        score: Math.floor(Math.random() * 50) + 10,
        coViewCount: Math.floor(Math.random() * 100),
        coPurchaseCount: Math.floor(Math.random() * 20),
        lastUpdatedAt: new Date(),
      })),
      totalAssociations: relatedProducts.length,
      lastCalculatedAt: new Date(),
    })
  }

  await ItemAssociation.insertMany(associations)
  logger.info(`Created ${associations.length} item associations`)

  logger.info('Seed completed successfully!')
  logger.info(`
Summary:
- Products: ${products.length}
- Users: ${users.length + 1} (including demo user)
- Events: ${eventData.length}
- Item Associations: ${associations.length}

Demo credentials:
- Email: demo@example.com
- Password: demo123
  `)

  await mongoose.connection.close()
  process.exit(0)
}

seed().catch(error => {
  logger.error('Seed failed:', error)
  process.exit(1)
})
