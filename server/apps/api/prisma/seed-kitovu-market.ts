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

const API_BASE_URL = (
  process.env.ASSET_API_URL ||
  'https://upward-api.goodtenants.io'
)
  .replace(/\/+$/, '')
  .replace(/\/api\/v1$/, '')

const ASSET_BASE = `${API_BASE_URL}/api/v1/public/documents/marketplace/kitovu-market`

const PRODUCT_IMAGES: Record<string, string> = {
  // Uploaded to Upward S3 (marketplace/kitovu-market/*)
  frozen_chicken_laps: `${ASSET_BASE}/frozen-chicken-laps.jpg`,
  chicken_orobo: `${ASSET_BASE}/chicken-laps-orobo.webp`,
  chicken_wings: `${ASSET_BASE}/chicken-wings.jpg`,
  chicken_drumsticks: `${ASSET_BASE}/chicken-drumsticks.jpg`,
  beef: `${ASSET_BASE}/beef.jpg`,
  goat_meat: `${ASSET_BASE}/goat-meat.jpg`,
  croaker: `${ASSET_BASE}/croaker-fish.webp`,
  hake: `${ASSET_BASE}/hake-panla.jpg`,
  crayfish: `${ASSET_BASE}/crayfish.jpg`,
  eggs_medium: `${ASSET_BASE}/eggs-medium.jpg`,
  eggs_big: `${ASSET_BASE}/eggs-big.jpg`,
  cheddar: `${ASSET_BASE}/cheddar-cheese-emborg.webp`,
  margarine: `${ASSET_BASE}/blue-band-margarine.png`,
  tomatoes_basket: `${ASSET_BASE}/fresh-tomatoes-basket.jpg`,
  salmon: `${ASSET_BASE}/salmon-fillet.jpg`,
  pork: `${ASSET_BASE}/pork.jpg`,
  devon_kings_oil: `${ASSET_BASE}/devon-kings-oil-5l.png`,

  // Curated fallbacks for items whose images were not in drive-download part 1 (A–P)
  turkey: 'https://api.openverse.org/v1/images/77d6c2f5-db66-436e-a098-7ac513d8ab5c/thumb/',
  ram_meat: 'https://api.openverse.org/v1/images/0b34d91d-b1f2-49b8-bf63-fc75be0fbc5d/thumb/',
  snails: 'https://api.openverse.org/v1/images/90b96a8e-6986-4db0-aec3-0f15b0e866ea/thumb/',
  mackerel: 'https://api.openverse.org/v1/images/eb298329-dd5a-4d3e-b806-528896ebb1ab/thumb/',
  sardines: 'https://api.openverse.org/v1/images/91a6e17e-f681-4e44-92cc-7c7e012942c4/thumb/',
  prawns: 'https://api.openverse.org/v1/images/be18b833-4afa-4399-b69a-726b4cee43cd/thumb/',
  tuna: 'https://api.openverse.org/v1/images/b0cd82fd-d831-4d17-b759-b16b49673b4f/thumb/',
}

interface KitovuItemSeed {
  subcategory: string
  product: string
  packSize: string
  price: number
  imageKey: keyof typeof PRODUCT_IMAGES
}

const KITOVU_ITEMS: KitovuItemSeed[] = [
  // Poultry & meat
  { subcategory: 'Poultry & meat', product: '2kg of frozen chicken laps', packSize: '2kg', price: 11600, imageKey: 'frozen_chicken_laps' },
  { subcategory: 'Poultry & meat', product: '2kg of chicken laps, Orobo (hard)', packSize: '2kg', price: 12200, imageKey: 'chicken_orobo' },
  { subcategory: 'Poultry & meat', product: '2kg of chicken wings', packSize: '2kg', price: 13700, imageKey: 'chicken_wings' },
  { subcategory: 'Poultry & meat', product: '2kg of chicken drumsticks', packSize: '2kg', price: 12100, imageKey: 'chicken_drumsticks' },
  { subcategory: 'Poultry & meat', product: '2kg of turkey, frozen', packSize: '2kg', price: 19200, imageKey: 'turkey' },
  { subcategory: 'Poultry & meat', product: '1kg of beef', packSize: '1kg', price: 8600, imageKey: 'beef' },
  { subcategory: 'Poultry & meat', product: '1kg of goat meat', packSize: '1kg', price: 9500, imageKey: 'goat_meat' },
  { subcategory: 'Poultry & meat', product: '1kg of ram meat', packSize: '1kg', price: 10500, imageKey: 'ram_meat' },
  { subcategory: 'Poultry & meat', product: '1kg of pork', packSize: '1kg', price: 6200, imageKey: 'pork' },
  { subcategory: 'Poultry & meat', product: '1 big snail', packSize: '1 piece', price: 3500, imageKey: 'snails' },

  // Fish & seafood
  { subcategory: 'Fish & seafood', product: '2kg of titus (mackerel)', packSize: '2kg', price: 17700, imageKey: 'mackerel' },
  { subcategory: 'Fish & seafood', product: '2kg of croaker fish', packSize: '2kg', price: 10600, imageKey: 'croaker' },
  { subcategory: 'Fish & seafood', product: '2.5kg of Hake (panla)', packSize: '2.5kg', price: 10800, imageKey: 'hake' },
  { subcategory: 'Fish & seafood', product: '10 packs of Titus sardines', packSize: '10 packs', price: 16500, imageKey: 'sardines' },
  { subcategory: 'Fish & seafood', product: '2kg of Crayfish (half paint bucket)', packSize: '2kg (half paint bucket)', price: 7400, imageKey: 'crayfish' },
  { subcategory: 'Fish & seafood', product: '1kg of shrimps/prawns', packSize: '1kg', price: 10100, imageKey: 'prawns' },
  { subcategory: 'Fish & seafood', product: '1kg of salmon fillet', packSize: '1kg', price: 39100, imageKey: 'salmon' },
  { subcategory: 'Fish & seafood', product: '3 packs of tuna chunks in sunflower oil, Princes', packSize: '3 packs', price: 9900, imageKey: 'tuna' },

  // Eggs, dairy & spreads
  { subcategory: 'Eggs, dairy & spreads', product: '1 crate of eggs (medium)', packSize: '1 crate', price: 6400, imageKey: 'eggs_medium' },
  { subcategory: 'Eggs, dairy & spreads', product: '1 crate of eggs (big)', packSize: '1 crate', price: 6900, imageKey: 'eggs_big' },
  { subcategory: 'Eggs, dairy & spreads', product: '200g block of cheddar cheese, Emborg', packSize: '200g block', price: 12000, imageKey: 'cheddar' },
  { subcategory: 'Eggs, dairy & spreads', product: '900g tub of blue band margarine', packSize: '900g tub', price: 8500, imageKey: 'margarine' },

  // Fresh produce
  { subcategory: 'Fresh produce', product: 'Quarter basket (big) of Fresh tomatoes', packSize: 'Quarter basket (big)', price: 12600, imageKey: 'tomatoes_basket' },

  // Oils
  { subcategory: 'Oils', product: "5L of Devon King's vegetable oil", packSize: '5L', price: 9900, imageKey: 'devon_kings_oil' },
]

export async function seedKitovuMarket(client: PrismaClient = prisma) {
  console.log('🛒 Seeding Kitovu Market (24 curated smaller-package items)...')

  // 1. Ensure Estate Delivery Zones (AMITY: 13 & 19, PRINDEX / Oakside: 13 & 19, 72h cutoff)
  await client.upward_commerce_delivery_zone.upsert({
    where: { tag: 'AMITY' },
    update: {
      name: 'Amity Estate (2 Funsho St Link, Iwaya, Yaba)',
      state: 'Lagos',
      region: '2 Funsho Street Link, Iwaya, Yaba',
      areasCovered: '2 Funsho Street Link, Iwaya, Yaba — Delivered to estate drop-off point (provide Apartment / Room No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      deliveryDaysOfMonth: [13, 19],
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: '13th & 19th of every month (72h cutoff)',
      sortOrder: 0,
    },
    create: {
      tag: 'AMITY',
      name: 'Amity Estate (2 Funsho St Link, Iwaya, Yaba)',
      state: 'Lagos',
      region: '2 Funsho Street Link, Iwaya, Yaba',
      areasCovered: '2 Funsho Street Link, Iwaya, Yaba — Delivered to estate drop-off point (provide Apartment / Room No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      deliveryDaysOfMonth: [13, 19],
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: '13th & 19th of every month (72h cutoff)',
      sortOrder: 0,
    },
  })

  await client.upward_commerce_delivery_zone.upsert({
    where: { tag: 'PRINDEX' },
    update: {
      name: 'Oakside Apartments (51 Club Rd, Yabatech GRA)',
      state: 'Lagos',
      region: '51 Club Road, Yabatech GRA',
      areasCovered: '51 Club Road, Yabatech GRA — Delivered to estate drop-off point (provide Apartment / Room No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      deliveryDaysOfMonth: [13, 19],
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: '13th & 19th of every month (72h cutoff)',
      sortOrder: 1,
    },
    create: {
      tag: 'PRINDEX',
      name: 'Oakside Apartments (51 Club Rd, Yabatech GRA)',
      state: 'Lagos',
      region: '51 Club Road, Yabatech GRA',
      areasCovered: '51 Club Road, Yabatech GRA — Delivered to estate drop-off point (provide Apartment / Room No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      deliveryDaysOfMonth: [13, 19],
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: '13th & 19th of every month (72h cutoff)',
      sortOrder: 1,
    },
  })
  console.log('  📍 Upserted estate delivery zones: AMITY ([13, 19]) & PRINDEX/Oakside ([13, 19])')

  // 2. Kitovu Vendor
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
      deliveryDaysOfMonth: [13, 19],
      cutoffHoursBeforeDelivery: 72,
      deliveryScheduleNote:
        'Delivered to your estate drop-off point on your estate’s scheduled drop days. Pay at least 72 hours before delivery to keep your locked prices.',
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
      deliveryDaysOfMonth: [13, 19],
      cutoffHoursBeforeDelivery: 72,
      deliveryScheduleNote:
        'Delivered to your estate drop-off point on your estate’s scheduled drop days. Pay at least 72 hours before delivery to keep your locked prices.',
    },
  })
  console.log(`  🏪 Upserted vendor: ${kitovuVendor.name} (id=${kitovuVendor.id})`)

  // 3. Separate Lifestyle Category & Goal for Market / Foodstuff
  const marketCategory = await client.upward_goal_category.upsert({
    where: { slug: 'market' },
    update: {
      title: 'Market & Foodstuff',
      description:
        'Fresh proteins, seafood, eggs, dairy, and produce delivered on your estate’s scheduled drop days.',
      iconName: 'ShoppingBag',
      sortOrder: 0,
      status: GoalPublishStatus.PUBLISHED,
    },
    create: {
      slug: 'market',
      title: 'Market & Foodstuff',
      description:
        'Fresh proteins, seafood, eggs, dairy, and produce delivered on your estate’s scheduled drop days.',
      iconName: 'ShoppingBag',
      sortOrder: 0,
      status: GoalPublishStatus.PUBLISHED,
    },
  })

  const marketGoal = await client.upward_goal.upsert({
    where: { slug: 'stock-up-foodstuff-market' },
    update: {
      categoryId: marketCategory.id,
      title: 'Stock up on foodstuff',
      tagline: 'Lock in foodstuff prices for your estate’s scheduled delivery days',
      targetType: GoalTargetType.CHECKLIST_ACTIONS,
      status: GoalPublishStatus.PUBLISHED,
    },
    create: {
      categoryId: marketCategory.id,
      slug: 'stock-up-foodstuff-market',
      title: 'Stock up on foodstuff',
      tagline: 'Lock in foodstuff prices for your estate’s scheduled delivery days',
      targetType: GoalTargetType.CHECKLIST_ACTIONS,
      status: GoalPublishStatus.PUBLISHED,
    },
  })
  console.log(`  📁 Upserted category "${marketCategory.title}" & goal "${marketGoal.title}"`)

  // 4. Upsert ONLY the 24 curated Kitovu Foodstuff Offerings
  let createdCount = 0
  let updatedCount = 0
  const activeOfferingIds: number[] = []

  for (const [idx, item] of KITOVU_ITEMS.entries()) {
    const existing = await client.upward_offering.findFirst({
      where: {
        vendorId: kitovuVendor.id,
        title: item.product,
      },
    })

    const imageUrl = PRODUCT_IMAGES[item.imageKey]

    let offeringId: number
    if (existing) {
      await client.upward_offering.update({
        where: { id: existing.id },
        data: {
          subtitle: `${item.packSize} · ${item.subcategory}`,
          description: `${item.product} supplied by Kitovu Market. Price includes delivery to your estate drop-off point on your chosen scheduled drop day. Add to your Market List to lock this price until the 72-hour cutoff.`,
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
          isFeatured: idx < 6,
        },
      })
      const existingMedia = await client.upward_offering_media.findFirst({
        where: { offeringId: existing.id, isPrimary: true },
      })
      if (existingMedia) {
        await client.upward_offering_media.update({
          where: { id: existingMedia.id },
          data: { mediaUrl: imageUrl },
        })
      } else {
        await client.upward_offering_media.create({
          data: {
            offeringId: existing.id,
            mediaUrl: imageUrl,
            isPrimary: true,
            sortOrder: 0,
          },
        })
      }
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
          description: `${item.product} supplied by Kitovu Market. Price includes delivery to your estate drop-off point on your chosen scheduled drop day. Add to your Market List to lock this price until the 72-hour cutoff.`,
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

    activeOfferingIds.push(offeringId)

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
    } else {
      await client.upward_goal_offering.update({
        where: { id: existingLink.id },
        data: {
          isRecommended: idx < 8,
          relevanceScore: Math.max(50, 100 - idx),
          sortOrder: idx + 1,
        },
      })
    }
  }

  // 5. Remove or archive any previous Kitovu offerings NOT in this exact 24-item list
  const obsoleteOfferings = await client.upward_offering.findMany({
    where: {
      vendorId: kitovuVendor.id,
      id: { notIn: activeOfferingIds },
    },
    select: { id: true, title: true },
  })

  let deletedOld = 0
  let archivedOld = 0
  for (const old of obsoleteOfferings) {
    await client.upward_goal_offering.deleteMany({ where: { offeringId: old.id } })
    await client.upward_market_list_item.deleteMany({ where: { offeringId: old.id } })

    const orderItemCount = await client.upward_commerce_order_item.count({
      where: { offeringId: old.id },
    })

    if (orderItemCount > 0) {
      await client.upward_offering.update({
        where: { id: old.id },
        data: {
          status: GoalPublishStatus.ARCHIVED,
          inStock: false,
          supportsMarketList: false,
        },
      })
      archivedOld++
    } else {
      await client.upward_offering_media.deleteMany({ where: { offeringId: old.id } })
      await client.upward_offering.delete({ where: { id: old.id } })
      deletedOld++
    }
  }

  console.log(
    `✅ Kitovu Market seed complete! Created ${createdCount}, updated ${updatedCount} offerings (total ${KITOVU_ITEMS.length}). Cleaned up ${deletedOld} deleted, ${archivedOld} archived old offerings.`,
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
