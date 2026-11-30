import * as fs from 'fs'
import * as path from 'path'
import {
  PrismaClient,
  GoalPublishStatus,
  GoalTargetType,
  OfferingType,
  OfferingPricingModel,
  DeliveryCoverageType,
  OfferingFulfillmentMode,
} from '@prisma/client'

// Load .env if DATABASE_URL isn't already set
const envPath = path.join(__dirname, '../.env')
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split('\n')
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx === -1) continue
    const key = trimmed.slice(0, eqIdx).trim()
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '')
    if (!process.env[key]) process.env[key] = val
  }
}

const prisma = new PrismaClient({
  log: ['error', 'warn'],
})

const CATEGORY_IMAGES: Record<string, string> = {
  'Poultry & meat':
    'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?w=800&auto=format&fit=crop&q=80',
  'Fish & seafood':
    'https://images.unsplash.com/photo-1510130387422-82bed34b37e9?w=800&auto=format&fit=crop&q=80',
  'Eggs, dairy & spreads':
    'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=800&auto=format&fit=crop&q=80',
  'Milk & beverages':
    'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=800&auto=format&fit=crop&q=80',
  'Fresh produce':
    'https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&auto=format&fit=crop&q=80',
  'Rice, beans & grains':
    'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=800&auto=format&fit=crop&q=80',
  'Pasta & noodles':
    'https://images.unsplash.com/photo-1551462147-ff29053bfc14?w=800&auto=format&fit=crop&q=80',
  Oils: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800&auto=format&fit=crop&q=80',
  'Seasoning, tomato paste & condiments':
    'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=800&auto=format&fit=crop&q=80',
}

interface KitovuItemSeed {
  subcategory: string
  product: string
  packSize: string
  price: number
}

const KITOVU_ITEMS: KitovuItemSeed[] = [
  // Poultry & meat
  { subcategory: 'Poultry & meat', product: 'Frozen chicken laps', packSize: 'Carton (10kg)', price: 53100 },
  { subcategory: 'Poultry & meat', product: 'Chicken laps, Orobo (hard)', packSize: 'Carton (10kg)', price: 51100 },
  { subcategory: 'Poultry & meat', product: 'Frozen chicken laps, half carton', packSize: 'Half carton (5kg)', price: 26500 },
  { subcategory: 'Poultry & meat', product: 'Chicken wings', packSize: 'Carton (10kg)', price: 56000 },
  { subcategory: 'Poultry & meat', product: 'Chicken drumsticks', packSize: 'Carton (10kg)', price: 57900 },
  { subcategory: 'Poultry & meat', product: 'Whole chicken, frozen (2–2.2kg)', packSize: 'Per bird', price: 11500 },
  { subcategory: 'Poultry & meat', product: 'Turkey, frozen', packSize: 'Carton', price: 82100 },
  { subcategory: 'Poultry & meat', product: 'Turkey, frozen, half carton', packSize: 'Half carton', price: 41000 },
  { subcategory: 'Poultry & meat', product: 'Beef', packSize: 'Per kg', price: 8600 },
  { subcategory: 'Poultry & meat', product: 'Goat meat', packSize: 'Per kg', price: 9500 },
  { subcategory: 'Poultry & meat', product: 'Ram meat', packSize: 'Per kg', price: 10500 },
  { subcategory: 'Poultry & meat', product: 'Pork', packSize: 'Per kg', price: 5700 },
  { subcategory: 'Poultry & meat', product: 'Snails, jumbo (live)', packSize: 'Per snail', price: 3000 },

  // Fish & seafood
  { subcategory: 'Fish & seafood', product: 'Titus (mackerel), frozen (Per kg)', packSize: 'Per kg', price: 8600 },
  { subcategory: 'Fish & seafood', product: 'Titus (mackerel), frozen (Carton)', packSize: 'Carton (~20kg)', price: 132300 },
  { subcategory: 'Fish & seafood', product: 'Croaker fish, frozen', packSize: 'Carton (20kg)', price: 106200 },
  { subcategory: 'Fish & seafood', product: 'Hake (panla), frozen', packSize: 'Carton', price: 58800 },
  { subcategory: 'Fish & seafood', product: 'Titus sardines', packSize: 'Carton (50 × 125g)', price: 77600 },
  { subcategory: 'Fish & seafood', product: 'Crayfish', packSize: 'Paint bucket', price: 12700 },
  { subcategory: 'Fish & seafood', product: 'Shrimps / prawns', packSize: 'Per kg', price: 9100 },
  { subcategory: 'Fish & seafood', product: 'Salmon fillet', packSize: 'Per kg', price: 38600 },
  { subcategory: 'Fish & seafood', product: 'Tuna chunks in sunflower oil, Princes', packSize: 'Carton (12 × 145g)', price: 39500 },

  // Eggs, dairy & spreads
  { subcategory: 'Eggs, dairy & spreads', product: 'Eggs, medium', packSize: 'Crate (30)', price: 5400 },
  { subcategory: 'Eggs, dairy & spreads', product: 'Eggs, big', packSize: 'Crate (30)', price: 5900 },
  { subcategory: 'Eggs, dairy & spreads', product: 'Cheddar cheese, Emborg', packSize: '200g block', price: 11500 },
  { subcategory: 'Eggs, dairy & spreads', product: 'Blue Band margarine', packSize: '900g tub', price: 7500 },

  // Milk & beverages
  { subcategory: 'Milk & beverages', product: 'Peak milk powder refill', packSize: '900g', price: 10100 },
  { subcategory: 'Milk & beverages', product: 'Dano milk powder refill', packSize: '320g', price: 3700 },
  { subcategory: 'Milk & beverages', product: 'Peak full cream milk powder sachets (14g)', packSize: 'Carton (210 sachets)', price: 25400 },
  { subcategory: 'Milk & beverages', product: 'Peak evaporated milk, full cream (160g tin)', packSize: 'Carton (24 tins)', price: 23700 },
  { subcategory: 'Milk & beverages', product: 'Peak filled evaporated milk (150g tin)', packSize: 'Carton (24 tins)', price: 16000 },
  { subcategory: 'Milk & beverages', product: 'Hollandia evaporated milk, full cream (50g)', packSize: 'Carton (48 × 50g)', price: 10500 },
  { subcategory: 'Milk & beverages', product: 'Hollandia evaporated milk, full cream (120g)', packSize: 'Carton (24 × 120g)', price: 10900 },
  { subcategory: 'Milk & beverages', product: 'Milo (Refill pack)', packSize: 'Refill pack', price: 3200 },
  { subcategory: 'Milk & beverages', product: 'Milo (Tin)', packSize: 'Tin', price: 4700 },
  { subcategory: 'Milk & beverages', product: 'Bournvita (Refill pack)', packSize: 'Refill pack', price: 3100 },
  { subcategory: 'Milk & beverages', product: 'Bournvita (Jar)', packSize: 'Jar', price: 4500 },
  { subcategory: 'Milk & beverages', product: 'Ovaltine', packSize: 'Refill pack', price: 3000 },
  { subcategory: 'Milk & beverages', product: 'Maltina, cans', packSize: 'Carton (24 × 33cl)', price: 14100 },
  { subcategory: 'Milk & beverages', product: 'Malta Guinness, cans', packSize: 'Carton (24 × 33cl)', price: 15700 },
  { subcategory: 'Milk & beverages', product: 'Chivita Exotic fruit juice', packSize: '1 litre pack', price: 1800 },

  // Fresh produce
  { subcategory: 'Fresh produce', product: 'Fresh tomatoes (Per kg)', packSize: 'Per kg', price: 900 },
  { subcategory: 'Fresh produce', product: 'Fresh tomatoes, round (Big basket)', packSize: 'Big basket', price: 46300 },
  { subcategory: 'Fresh produce', product: 'Pepper, rodo (scotch bonnet)', packSize: 'Per kg', price: 1500 },
  { subcategory: 'Fresh produce', product: 'Pepper, tatashe (red bell)', packSize: 'Per kg', price: 2900 },
  { subcategory: 'Fresh produce', product: 'Pepper, shombo (long red)', packSize: 'Per kg', price: 2300 },
  { subcategory: 'Fresh produce', product: 'Pepper, mixed (Big bag)', packSize: 'Big bag', price: 109600 },
  { subcategory: 'Fresh produce', product: 'Pepper, mixed (Medium bag)', packSize: 'Medium bag', price: 46300 },
  { subcategory: 'Fresh produce', product: 'Onions, white (Per kg)', packSize: 'Per kg', price: 2500 },
  { subcategory: 'Fresh produce', product: 'Onions (Paint bucket)', packSize: 'Paint bucket', price: 9700 },
  { subcategory: 'Fresh produce', product: 'Onions (Quarter bag)', packSize: 'Quarter bag', price: 69800 },
  { subcategory: 'Fresh produce', product: 'Yam', packSize: 'Per tuber (medium)', price: 2300 },
  { subcategory: 'Fresh produce', product: 'Irish potatoes', packSize: 'Big basket', price: 40800 },

  // Rice, beans & grains
  { subcategory: 'Rice, beans & grains', product: 'Rice, Royal Stallion (short grain)', packSize: '50kg bag', price: 53600 },
  { subcategory: 'Rice, beans & grains', product: "Rice, Mama's Pride (long grain)", packSize: '50kg bag', price: 84700 },
  { subcategory: 'Rice, beans & grains', product: 'Honey beans (oloyin)', packSize: '50kg bag', price: 81900 },
  { subcategory: 'Rice, beans & grains', product: 'Brown beans', packSize: '50kg bag', price: 73000 },
  { subcategory: 'Rice, beans & grains', product: 'White beans', packSize: '50kg bag', price: 73000 },
  { subcategory: 'Rice, beans & grains', product: 'Garri, white', packSize: '50kg bag', price: 22500 },
  { subcategory: 'Rice, beans & grains', product: 'Honeywell semo', packSize: '5kg', price: 7100 },

  // Pasta & noodles
  { subcategory: 'Pasta & noodles', product: 'Spaghetti, Bonita', packSize: '500g pack', price: 1100 },
  { subcategory: 'Pasta & noodles', product: 'Spaghetti, Golden Penny', packSize: 'Carton (20 × 500g)', price: 24400 },
  { subcategory: 'Pasta & noodles', product: 'Indomie noodles 120g', packSize: 'Carton', price: 13900 },

  // Oils
  { subcategory: 'Oils', product: 'Vegetable oil, local (25 litres)', packSize: '25 litres', price: 59300 },
  { subcategory: 'Oils', product: 'Vegetable oil, local (5 litres)', packSize: '5 litres', price: 10700 },
  { subcategory: 'Oils', product: 'Palm oil, local (5 litres)', packSize: '5 litres', price: 8400 },
  { subcategory: 'Oils', product: "Devon King's vegetable oil", packSize: '5 litres', price: 9400 },

  // Seasoning, tomato paste & condiments
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Tomato paste, Gino sachets', packSize: 'Carton (50 × 70g)', price: 11200 },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Tin tomato paste, Gino 400g', packSize: 'Carton (24 × 400g)', price: 29200 },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Gino Party Jollof tomato seasoning mix', packSize: 'Carton (50 × 65g)', price: 7900 },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Knorr chicken seasoning cubes', packSize: 'Half carton (7 packs × 50 cubes)', price: 14100 },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Dangote salt', packSize: 'Half bag (10 × 1kg)', price: 3900 },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Gino curry powder (4g sachets)', packSize: 'Half carton (100 sachets)', price: 4500 },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Gino dried thyme (sachets)', packSize: 'Half carton (100 sachets)', price: 6500 },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Bama mayonnaise', packSize: 'Carton (12 × 810ml)', price: 47000 },
]

export async function seedKitovuMarket(client: PrismaClient) {
  console.log('🛒 Seeding Kitovu Market List partner, estate delivery zones & 75 foodstuff items...')

  // 1. Estate-scoped Delivery Zones: Amity & Prindex
  await client.upward_commerce_delivery_zone.upsert({
    where: { tag: 'AMITY' },
    update: {
      name: 'Amity Estate',
      state: 'Lagos',
      region: 'Amity Estate Drop-off',
      areasCovered: 'Amity Estate — Delivered to estate drop-off point (provide Apartment / Room No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      estimatedDeliveryDays: '17th & 30th of every month (72h cutoff)',
      sortOrder: 0,
    },
    create: {
      tag: 'AMITY',
      name: 'Amity Estate',
      state: 'Lagos',
      region: 'Amity Estate Drop-off',
      areasCovered: 'Amity Estate — Delivered to estate drop-off point (provide Apartment / Room No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      estimatedDeliveryDays: '17th & 30th of every month (72h cutoff)',
      sortOrder: 0,
    },
  })

  await client.upward_commerce_delivery_zone.upsert({
    where: { tag: 'PRINDEX' },
    update: {
      name: 'Prindex Estate',
      state: 'Lagos',
      region: 'Prindex Estate Drop-off',
      areasCovered: 'Prindex Estate — Delivered to estate drop-off point (provide Apartment / Room No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      estimatedDeliveryDays: '17th & 30th of every month (72h cutoff)',
      sortOrder: 1,
    },
    create: {
      tag: 'PRINDEX',
      name: 'Prindex Estate',
      state: 'Lagos',
      region: 'Prindex Estate Drop-off',
      areasCovered: 'Prindex Estate — Delivered to estate drop-off point (provide Apartment / Room No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      estimatedDeliveryDays: '17th & 30th of every month (72h cutoff)',
      sortOrder: 1,
    },
  })
  console.log('  📍 Upserted estate delivery zones: AMITY & PRINDEX')

  // 2. Kitovu Vendor (Scheduled Cycle: 17th & 30th, 72h cutoff)
  const kitovuVendor = await client.upward_commerce_vendor.upsert({
    where: { slug: 'kitovu' },
    update: {
      name: 'Kitovu Market',
      logoUrl:
        'https://images.unsplash.com/photo-1542838132-92c53300491e?w=200&auto=format&fit=crop&q=80',
      email: 'orders@kitovu.ng',
      phone: '+234 800 548 6880',
      rating: 4.95,
      isActive: true,
      defaultDeliveryCoverage: DeliveryCoverageType.REGIONAL_ZONES,
      defaultDeliveryZones: ['AMITY', 'PRINDEX'],
      fulfillmentMode: OfferingFulfillmentMode.SCHEDULED_CYCLE,
      deliveryDaysOfMonth: [17, 30],
      cutoffHoursBeforeDelivery: 72,
      deliveryScheduleNote:
        'Delivered to your estate drop-off point on the 17th & 30th of every month. Pay at least 72 hours before delivery to keep your locked prices.',
    },
    create: {
      name: 'Kitovu Market',
      slug: 'kitovu',
      logoUrl:
        'https://images.unsplash.com/photo-1542838132-92c53300491e?w=200&auto=format&fit=crop&q=80',
      email: 'orders@kitovu.ng',
      phone: '+234 800 548 6880',
      rating: 4.95,
      isActive: true,
      defaultDeliveryCoverage: DeliveryCoverageType.REGIONAL_ZONES,
      defaultDeliveryZones: ['AMITY', 'PRINDEX'],
      fulfillmentMode: OfferingFulfillmentMode.SCHEDULED_CYCLE,
      deliveryDaysOfMonth: [17, 30],
      cutoffHoursBeforeDelivery: 72,
      deliveryScheduleNote:
        'Delivered to your estate drop-off point on the 17th & 30th of every month. Pay at least 72 hours before delivery to keep your locked prices.',
    },
  })
  console.log(`  🏪 Upserted vendor: ${kitovuVendor.name} (id=${kitovuVendor.id})`)

  // 3. Separate Lifestyle Category & Goal for Market / Foodstuff
  const marketCategory = await client.upward_goal_category.upsert({
    where: { slug: 'market' },
    update: {
      title: 'Market & Foodstuff',
      description:
        'Bulk foodstuffs, proteins, grains, and kitchen staples delivered on scheduled estate drop days (17th & 30th).',
      iconName: 'ShoppingBag',
      sortOrder: 0,
      status: GoalPublishStatus.PUBLISHED,
    },
    create: {
      slug: 'market',
      title: 'Market & Foodstuff',
      description:
        'Bulk foodstuffs, proteins, grains, and kitchen staples delivered on scheduled estate drop days (17th & 30th).',
      iconName: 'ShoppingBag',
      sortOrder: 0,
      status: GoalPublishStatus.PUBLISHED,
    },
  })

  const marketGoal = await client.upward_goal.upsert({
    where: { slug: 'stock-up-foodstuff-market' },
    update: {
      categoryId: marketCategory.id,
      title: 'Stock up on bulk foodstuff',
      tagline: 'Lock in wholesale foodstuff prices for the 17th & 30th estate drops',
      targetType: GoalTargetType.CHECKLIST_ACTIONS,
      status: GoalPublishStatus.PUBLISHED,
    },
    create: {
      categoryId: marketCategory.id,
      slug: 'stock-up-foodstuff-market',
      title: 'Stock up on bulk foodstuff',
      tagline: 'Lock in wholesale foodstuff prices for the 17th & 30th estate drops',
      targetType: GoalTargetType.CHECKLIST_ACTIONS,
      status: GoalPublishStatus.PUBLISHED,
    },
  })
  console.log(`  📁 Upserted category "${marketCategory.title}" & goal "${marketGoal.title}"`)

  // 4. Upsert all 75 Kitovu Foodstuff Offerings
  let createdCount = 0
  let updatedCount = 0

  for (const [idx, item] of KITOVU_ITEMS.entries()) {
    const existing = await client.upward_offering.findFirst({
      where: {
        vendorId: kitovuVendor.id,
        title: item.product,
      },
    })

    const imageUrl =
      CATEGORY_IMAGES[item.subcategory] ||
      'https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&auto=format&fit=crop&q=80'

    let offeringId: number
    if (existing) {
      await client.upward_offering.update({
        where: { id: existing.id },
        data: {
          subtitle: `${item.packSize} · ${item.subcategory}`,
          description: `${item.product} (${item.packSize}) supplied by Kitovu Market. Price includes delivery to your estate drop-off point on the 17th & 30th of every month. Add to your Market List to lock this price until the 72-hour cutoff.`,
          price: item.price,
          packSize: item.packSize,
          subcategory: item.subcategory,
          supportsMarketList: true,
          voucherEligible: true,
          inStock: true,
          deliveryAvailable: true,
          deliveryCoverageType: DeliveryCoverageType.REGIONAL_ZONES,
          deliveryZones: ['AMITY', 'PRINDEX'],
          status: GoalPublishStatus.PUBLISHED,
        },
      })
      offeringId = existing.id
      updatedCount++
    } else {
      const created = await client.upward_offering.create({
        data: {
          vendorId: kitovuVendor.id,
          type: OfferingType.PRODUCT,
          pricingModel: OfferingPricingModel.FIXED,
          title: item.product,
          subtitle: `${item.packSize} · ${item.subcategory}`,
          description: `${item.product} (${item.packSize}) supplied by Kitovu Market. Price includes delivery to your estate drop-off point on the 17th & 30th of every month. Add to your Market List to lock this price until the 72-hour cutoff.`,
          currency: 'NGN',
          price: item.price,
          packSize: item.packSize,
          subcategory: item.subcategory,
          supportsMarketList: true,
          voucherEligible: true,
          inStock: true,
          deliveryAvailable: true,
          deliveryCoverageType: DeliveryCoverageType.REGIONAL_ZONES,
          deliveryZones: ['AMITY', 'PRINDEX'],
          leadTimeDays: 3,
          status: GoalPublishStatus.PUBLISHED,
          isFeatured: idx < 6,
        },
      })
      await client.upward_offering_media.create({
        data: {
          offeringId: created.id,
          mediaUrl: imageUrl,
          isPrimary: true,
          sortOrder: 0,
        },
      })
      offeringId = created.id
      createdCount++
    }

    // Ensure goal link exists
    const existingLink = await client.upward_goal_offering.findFirst({
      where: {
        goalId: marketGoal.id,
        offeringId,
      },
    })
    if (!existingLink) {
      await client.upward_goal_offering.create({
        data: {
          goalId: marketGoal.id,
          offeringId,
          isRecommended: idx < 8,
          relevanceScore: Math.max(50, 100 - idx),
          sortOrder: idx + 1,
        },
      })
    }
  }

  console.log(
    `✅ Kitovu Market seed complete! Created ${createdCount}, updated ${updatedCount} offerings (total ${KITOVU_ITEMS.length}).`,
  )
}

if (require.main === module) {
  seedKitovuMarket(prisma)
    .then(async () => {
      await prisma.$disconnect()
      process.exit(0)
    })
    .catch(async (err) => {
      console.error('❌ Kitovu Market seed failed:', err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
