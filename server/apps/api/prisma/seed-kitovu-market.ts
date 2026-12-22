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

// Explicit upcoming delivery cycles: Last Saturday of Jan 2027 & First Saturday of Feb 2027
const SCHEDULED_DELIVERY_DATES = ['2027-01-30', '2027-02-06']
const ESTIMATED_DELIVERY_LABEL = 'Sat, Jan 30 & Sat, Feb 6, 2027 (72h cutoff)'

const PRODUCT_IMAGES: Record<string, string> = {
  // Uploaded to Upward S3 (marketplace/kitovu-market/*)
  frozen_chicken_laps: `${ASSET_BASE}/frozen-chicken-laps.jpg`,
  chicken_orobo: `${ASSET_BASE}/chicken-laps-orobo.webp`,
  chicken_wings: `${ASSET_BASE}/chicken-wings.jpg`,
  chicken_drumsticks: `${ASSET_BASE}/chicken-drumsticks.jpg`,
  beef: `${ASSET_BASE}/beef.jpg`,
  goat_meat: `${ASSET_BASE}/goat-meat.jpg`,
  pork: `${ASSET_BASE}/pork.jpg`,
  croaker: `${ASSET_BASE}/croaker-fish.webp`,
  hake: `${ASSET_BASE}/hake-panla.jpg`,
  crayfish: `${ASSET_BASE}/crayfish.jpg`,
  salmon: `${ASSET_BASE}/salmon-fillet.jpg`,
  eggs_medium: `${ASSET_BASE}/eggs-medium.jpg`,
  eggs_big: `${ASSET_BASE}/eggs-big.jpg`,
  cheddar: `${ASSET_BASE}/cheddar-cheese-emborg.webp`,
  margarine: `${ASSET_BASE}/blue-band-margarine.png`,
  peak_milk_refill_900g: `${ASSET_BASE}/peak-milk-refill-900g.png`,
  dano_milk_refill_320g: `${ASSET_BASE}/dano-milk-refill-320g.jpg`,
  peak_milk_sachets_14g: `${ASSET_BASE}/peak-milk-sachets-14g.webp`,
  peak_evap_full_cream_160g: `${ASSET_BASE}/peak-evap-full-cream-160g.jpg`,
  peak_evap_filled_150g: `${ASSET_BASE}/peak-evap-filled-150g.jpg`,
  hollandia_evap_50g: `${ASSET_BASE}/hollandia-evap-50g.jpg`,
  hollandia_evap_120g: `${ASSET_BASE}/hollandia-evap-120g.jpg`,
  milo_refill: `${ASSET_BASE}/milo-refill.jpg`,
  milo_tin: `${ASSET_BASE}/milo-tin.jpg`,
  bournvita_refill: `${ASSET_BASE}/bournvita-refill.jpg`,
  bournvita_jar: `${ASSET_BASE}/bournvita-jar.png`,
  ovaltine_refill: `${ASSET_BASE}/ovaltine-refill.jpg`,
  maltina_carton: `${ASSET_BASE}/maltina-carton.jpg`,
  malta_guinness_carton: `${ASSET_BASE}/malta-guinness-carton.jpg`,
  chivita_exotic_1l: `${ASSET_BASE}/chivita-exotic-1l.jpg`,
  tomatoes_basket: `${ASSET_BASE}/fresh-tomatoes-basket.jpg`,
  pepper_rodo: `${ASSET_BASE}/pepper-rodo.jpg`,
  pepper_mixed_big: `${ASSET_BASE}/pepper-mixed-big-bag.png`,
  pepper_mixed_medium: `${ASSET_BASE}/pepper-mixed-medium-bag.png`,
  onions_paint_bucket: `${ASSET_BASE}/onions-paint-bucket.jpg`,
  onions_quarter_bag: `${ASSET_BASE}/onions-quarter-bag.jpg`,
  irish_potatoes_basket: `${ASSET_BASE}/irish-potatoes-basket.jpg`,
  honey_beans_50kg: `${ASSET_BASE}/honey-beans-50kg.jpg`,
  brown_beans_50kg: `${ASSET_BASE}/brown-beans-50kg.jpg`,
  garri_white_50kg: `${ASSET_BASE}/garri-white-50kg.jpg`,
  honeywell_semo_5kg: `${ASSET_BASE}/honeywell-semo-5kg.jpg`,
  indomie_120g_carton: `${ASSET_BASE}/indomie-120g-carton.jpg`,
  palm_oil_5l: `${ASSET_BASE}/palm-oil-5l.jpg`,
  devon_kings_oil: `${ASSET_BASE}/devon-kings-oil-5l.png`,
  gino_party_jollof: `${ASSET_BASE}/gino-party-jollof.jpg`,
  knorr_chicken_cubes: `${ASSET_BASE}/knorr-chicken-cubes.jpg`,
  dangote_salt_half_bag: `${ASSET_BASE}/dangote-salt-half-bag.jpg`,
  gino_curry_powder: `${ASSET_BASE}/gino-curry-powder.jpg`,
  gino_dried_thyme: `${ASSET_BASE}/gino-dried-thyme.jpg`,
  bama_mayonnaise: `${ASSET_BASE}/bama-mayonnaise.png`,

  // Curated fallbacks for items not in drive-download part 1 (A–P)
  turkey: 'https://api.openverse.org/v1/images/77d6c2f5-db66-436e-a098-7ac513d8ab5c/thumb/',
  ram_meat: 'https://api.openverse.org/v1/images/0b34d91d-b1f2-49b8-bf63-fc75be0fbc5d/thumb/',
  snails: 'https://api.openverse.org/v1/images/90b96a8e-6986-4db0-aec3-0f15b0e866ea/thumb/',
  mackerel: 'https://api.openverse.org/v1/images/eb298329-dd5a-4d3e-b806-528896ebb1ab/thumb/',
  sardines: 'https://api.openverse.org/v1/images/91a6e17e-f681-4e44-92cc-7c7e012942c4/thumb/',
  prawns: 'https://api.openverse.org/v1/images/be18b833-4afa-4399-b69a-726b4cee43cd/thumb/',
  tuna: 'https://api.openverse.org/v1/images/b0cd82fd-d831-4d17-b759-b16b49673b4f/thumb/',
  pepper_tatashe: `${ASSET_BASE}/pepper-mixed-medium-bag.png`,
  pepper_shombo: `${ASSET_BASE}/pepper-rodo.jpg`,
  onions_white: `${ASSET_BASE}/onions-paint-bucket.jpg`,
  yam_tubers: 'https://images.unsplash.com/photo-1596097635121-14b63b7a0c19?w=600&auto=format&fit=crop&q=80',
  rice_royal_stallion: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&auto=format&fit=crop&q=80',
  rice_mamas_pride: 'https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?w=600&auto=format&fit=crop&q=80',
  white_beans_50kg: `${ASSET_BASE}/brown-beans-50kg.jpg`,
  spaghetti_bonita: 'https://images.unsplash.com/photo-1551462147-37885acc36f1?w=600&auto=format&fit=crop&q=80',
  spaghetti_golden_penny: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=600&auto=format&fit=crop&q=80',
  vegetable_oil_local: `${ASSET_BASE}/devon-kings-oil-5l.png`,
  gino_tomato_paste: `${ASSET_BASE}/gino-party-jollof.jpg`,
}

interface KitovuItemSeed {
  subcategory: string
  product: string
  packSize: string
  price: number
  imageKey: keyof typeof PRODUCT_IMAGES
}

const KITOVU_ITEMS: KitovuItemSeed[] = [
  // Poultry & meat (10)
  { subcategory: 'Poultry & meat', product: '2kg of frozen chicken laps', packSize: '2kg', price: 11800, imageKey: 'frozen_chicken_laps' },
  { subcategory: 'Poultry & meat', product: '2kg of chicken laps, Orobo (hard)', packSize: '2kg', price: 12400, imageKey: 'chicken_orobo' },
  { subcategory: 'Poultry & meat', product: '2kg of chicken wings', packSize: '2kg', price: 13900, imageKey: 'chicken_wings' },
  { subcategory: 'Poultry & meat', product: '2kg of chicken drumsticks', packSize: '2kg', price: 12300, imageKey: 'chicken_drumsticks' },
  { subcategory: 'Poultry & meat', product: '2kg of turkey, frozen', packSize: '2kg', price: 19600, imageKey: 'turkey' },
  { subcategory: 'Poultry & meat', product: '1kg of beef', packSize: '1kg', price: 9000, imageKey: 'beef' },
  { subcategory: 'Poultry & meat', product: '1kg of goat meat', packSize: '1kg', price: 10000, imageKey: 'goat_meat' },
  { subcategory: 'Poultry & meat', product: '1kg of ram meat', packSize: '1kg', price: 11000, imageKey: 'ram_meat' },
  { subcategory: 'Poultry & meat', product: '1kg of pork', packSize: '1kg', price: 6500, imageKey: 'pork' },
  { subcategory: 'Poultry & meat', product: '1 big snail', packSize: '1 piece', price: 3700, imageKey: 'snails' },

  // Fish & seafood (8)
  { subcategory: 'Fish & seafood', product: '2kg of titus (mackerel)', packSize: '2kg', price: 18100, imageKey: 'mackerel' },
  { subcategory: 'Fish & seafood', product: '2kg of croaker fish', packSize: '2kg', price: 10800, imageKey: 'croaker' },
  { subcategory: 'Fish & seafood', product: '2.5kg of Hake (panla)', packSize: '2.5kg', price: 11000, imageKey: 'hake' },
  { subcategory: 'Fish & seafood', product: '10 packs of Titus sardines', packSize: '10 packs', price: 17300, imageKey: 'sardines' },
  { subcategory: 'Fish & seafood', product: '2kg of Crayfish (half paint bucket)', packSize: '2kg (half paint bucket)', price: 7700, imageKey: 'crayfish' },
  { subcategory: 'Fish & seafood', product: '1kg of shrimps/prawns', packSize: '1kg', price: 10300, imageKey: 'prawns' },
  { subcategory: 'Fish & seafood', product: '1kg of salmon fillet', packSize: '1kg', price: 39800, imageKey: 'salmon' },
  { subcategory: 'Fish & seafood', product: '3 packs of tuna chunks in sunflower oil, Princes', packSize: '3 packs', price: 10300, imageKey: 'tuna' },

  // Eggs, dairy & spreads (4)
  { subcategory: 'Eggs, dairy & spreads', product: '1 crate of eggs (medium)', packSize: '1 crate', price: 6700, imageKey: 'eggs_medium' },
  { subcategory: 'Eggs, dairy & spreads', product: '1 crate of eggs (big)', packSize: '1 crate', price: 7200, imageKey: 'eggs_big' },
  { subcategory: 'Eggs, dairy & spreads', product: '200g block of cheddar cheese, Emborg', packSize: '200g block', price: 12500, imageKey: 'cheddar' },
  { subcategory: 'Eggs, dairy & spreads', product: '900g tub of blue band margarine', packSize: '900g tub', price: 8900, imageKey: 'margarine' },

  // Milk & beverages (15)
  { subcategory: 'Milk & beverages', product: '900g of Peak milk powder refill', packSize: '900g', price: 11100, imageKey: 'peak_milk_refill_900g' },
  { subcategory: 'Milk & beverages', product: '2 packs of 320g of Dano milk powder refill', packSize: '2 × 320g', price: 8600, imageKey: 'dano_milk_refill_320g' },
  { subcategory: 'Milk & beverages', product: '1 Carton (210 sachets) of Peak full cream milk powder sachets (14g)', packSize: '1 carton (210 × 14g)', price: 28100, imageKey: 'peak_milk_sachets_14g' },
  { subcategory: 'Milk & beverages', product: '1 Carton (24 tins) of Peak evaporated milk, full cream (160g tin)', packSize: '1 carton (24 × 160g)', price: 25900, imageKey: 'peak_evap_full_cream_160g' },
  { subcategory: 'Milk & beverages', product: '1 Carton (24 tins) of Peak filled evaporated milk (150g tin)', packSize: '1 carton (24 × 150g)', price: 17700, imageKey: 'peak_evap_filled_150g' },
  { subcategory: 'Milk & beverages', product: '1 Carton (48 sachets) of 50g Hollandia evaporated milk, full cream', packSize: '1 carton (48 × 50g)', price: 12000, imageKey: 'hollandia_evap_50g' },
  { subcategory: 'Milk & beverages', product: '1 Carton (24 sachets) of 120g Hollandia evaporated milk, full cream', packSize: '1 carton (24 × 120g)', price: 12900, imageKey: 'hollandia_evap_120g' },
  { subcategory: 'Milk & beverages', product: '3 Milo Refill packs', packSize: '3 packs', price: 10700, imageKey: 'milo_refill' },
  { subcategory: 'Milk & beverages', product: '3 Milo Tins', packSize: '3 tins', price: 15200, imageKey: 'milo_tin' },
  { subcategory: 'Milk & beverages', product: '3 Bournvita Refill packs', packSize: '3 packs', price: 10100, imageKey: 'bournvita_refill' },
  { subcategory: 'Milk & beverages', product: '3 Bournvita Jars', packSize: '3 jars', price: 14600, imageKey: 'bournvita_jar' },
  { subcategory: 'Milk & beverages', product: '3 Ovaltine Refill packs', packSize: '3 packs', price: 9800, imageKey: 'ovaltine_refill' },
  { subcategory: 'Milk & beverages', product: '1 Carton of Maltina (24 × 33cl) cans', packSize: '1 carton (24 × 33cl)', price: 15700, imageKey: 'maltina_carton' },
  { subcategory: 'Milk & beverages', product: '1 Carton of Malta Guinness (24 × 33cl) cans', packSize: '1 carton (24 × 33cl)', price: 17500, imageKey: 'malta_guinness_carton' },
  { subcategory: 'Milk & beverages', product: '6 1-litre packs of Chivita Exotic fruit juice', packSize: '6 × 1L', price: 12300, imageKey: 'chivita_exotic_1l' },

  // Fresh produce (11)
  { subcategory: 'Fresh produce', product: 'Quarter basket (big) of Fresh tomatoes', packSize: 'Quarter basket (big)', price: 13100, imageKey: 'tomatoes_basket' },
  { subcategory: 'Fresh produce', product: '2kg of Pepper, rodo (scotch bonnet)', packSize: '2kg', price: 3700, imageKey: 'pepper_rodo' },
  { subcategory: 'Fresh produce', product: '2kg of Pepper, tatashe (red bell)', packSize: '2kg', price: 6700, imageKey: 'pepper_tatashe' },
  { subcategory: 'Fresh produce', product: '2kg of Pepper, shombo (long red)', packSize: '2kg', price: 5300, imageKey: 'pepper_shombo' },
  { subcategory: 'Fresh produce', product: 'Big bag of Pepper, mixed', packSize: 'Big bag', price: 117600, imageKey: 'pepper_mixed_big' },
  { subcategory: 'Fresh produce', product: 'Medium bag of Pepper, mixed', packSize: 'Medium bag', price: 50400, imageKey: 'pepper_mixed_medium' },
  { subcategory: 'Fresh produce', product: '2kg of Onions, white', packSize: '2kg', price: 5900, imageKey: 'onions_white' },
  { subcategory: 'Fresh produce', product: 'Paint bucket of Onions', packSize: 'Paint bucket', price: 11100, imageKey: 'onions_paint_bucket' },
  { subcategory: 'Fresh produce', product: 'Quarter bag of Onions', packSize: 'Quarter bag', price: 75100, imageKey: 'onions_quarter_bag' },
  { subcategory: 'Fresh produce', product: '3 tubers of Yam (medium)', packSize: '3 tubers (medium)', price: 7700, imageKey: 'yam_tubers' },
  { subcategory: 'Fresh produce', product: 'Big basket of Irish potatoes', packSize: 'Big basket', price: 44200, imageKey: 'irish_potatoes_basket' },

  // Rice, beans & grains (7)
  { subcategory: 'Rice, beans & grains', product: '50kg bag of Rice, Royal Stallion (short grain)', packSize: '50kg bag', price: 58100, imageKey: 'rice_royal_stallion' },
  { subcategory: 'Rice, beans & grains', product: "50kg bag of Rice, Mama's Pride (long grain)", packSize: '50kg bag', price: 90700, imageKey: 'rice_mamas_pride' },
  { subcategory: 'Rice, beans & grains', product: '50kg bag of Honey beans (oloyin)', packSize: '50kg bag', price: 87700, imageKey: 'honey_beans_50kg' },
  { subcategory: 'Rice, beans & grains', product: '50kg bag of Brown beans', packSize: '50kg bag', price: 78400, imageKey: 'brown_beans_50kg' },
  { subcategory: 'Rice, beans & grains', product: '50kg bag of White beans', packSize: '50kg bag', price: 78400, imageKey: 'white_beans_50kg' },
  { subcategory: 'Rice, beans & grains', product: '50kg bag of Garri, white', packSize: '50kg bag', price: 25100, imageKey: 'garri_white_50kg' },
  { subcategory: 'Rice, beans & grains', product: '5kg of Honeywell semo', packSize: '5kg', price: 8300, imageKey: 'honeywell_semo_5kg' },

  // Pasta & noodles (3)
  { subcategory: 'Pasta & noodles', product: '6 packs (500g) of Spaghetti, Bonita', packSize: '6 × 500g', price: 8100, imageKey: 'spaghetti_bonita' },
  { subcategory: 'Pasta & noodles', product: '1 Carton (20 packs) of 500g Spaghetti, Golden Penny', packSize: '1 carton (20 × 500g)', price: 26800, imageKey: 'spaghetti_golden_penny' },
  { subcategory: 'Pasta & noodles', product: '1 Carton of Indomie noodles (120g)', packSize: '1 carton (120g)', price: 15500, imageKey: 'indomie_120g_carton' },

  // Oils (4)
  { subcategory: 'Oils', product: '25 litres of Vegetable oil, local (unbranded)', packSize: '25L', price: 63900, imageKey: 'vegetable_oil_local' },
  { subcategory: 'Oils', product: '5 litres of Vegetable oil, local (unbranded)', packSize: '5L', price: 12100, imageKey: 'vegetable_oil_local' },
  { subcategory: 'Oils', product: '5 litres of Palm oil, local (unbranded)', packSize: '5L', price: 9800, imageKey: 'palm_oil_5l' },
  { subcategory: 'Oils', product: "5L of Devon King's vegetable oil", packSize: '5L', price: 10300, imageKey: 'devon_kings_oil' },

  // Seasoning, tomato paste & condiments (8)
  { subcategory: 'Seasoning, tomato paste & condiments', product: '1 Carton (50 sachets) of Tomato paste (70g), Gino', packSize: '1 carton (50 × 70g)', price: 12300, imageKey: 'gino_tomato_paste' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: '1 Carton (24 tins) of Tin tomato paste (400g), Gino 400g', packSize: '1 carton (24 × 400g)', price: 32100, imageKey: 'gino_tomato_paste' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: '1 Carton (50 sachets) of Gino Party Jollof tomato seasoning mix (65g)', packSize: '1 carton (50 × 65g)', price: 8800, imageKey: 'gino_party_jollof' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Half carton (7 packs) of Knorr chicken seasoning cubes (50)', packSize: 'Half carton (7 packs)', price: 15700, imageKey: 'knorr_chicken_cubes' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Half bag (10 sachets) of Dangote salt (1kg)', packSize: 'Half bag (10 × 1kg)', price: 4600, imageKey: 'dangote_salt_half_bag' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Half carton (100 sachets) of Gino curry powder (4g sachets)', packSize: 'Half carton (100 × 4g)', price: 5200, imageKey: 'gino_curry_powder' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Half carton (100 sachets) Gino dried thyme (sachets)', packSize: 'Half carton (100 sachets)', price: 7300, imageKey: 'gino_dried_thyme' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: '6 jars of Bama mayonnaise (810ml)', packSize: '6 × 810ml', price: 25700, imageKey: 'bama_mayonnaise' },
]

export async function seedKitovuMarket(client: PrismaClient = prisma) {
  console.log(`🛒 Seeding Kitovu Market (${KITOVU_ITEMS.length} curated marketplace items)...`)

  // 1. Upsert Estate Delivery Zones with explicit scheduled delivery dates (2027-01-30 & 2027-02-06)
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
      scheduledDeliveryDates: SCHEDULED_DELIVERY_DATES,
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: ESTIMATED_DELIVERY_LABEL,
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
      scheduledDeliveryDates: SCHEDULED_DELIVERY_DATES,
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: ESTIMATED_DELIVERY_LABEL,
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
      scheduledDeliveryDates: SCHEDULED_DELIVERY_DATES,
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: ESTIMATED_DELIVERY_LABEL,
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
      scheduledDeliveryDates: SCHEDULED_DELIVERY_DATES,
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: ESTIMATED_DELIVERY_LABEL,
      sortOrder: 1,
    },
  })

  await client.upward_commerce_delivery_zone.upsert({
    where: { tag: 'LSDPC' },
    update: {
      name: 'LSDPC Estate (Glover St, Ebute Metta)',
      state: 'Lagos',
      region: 'Glover Street, Ebute Metta',
      areasCovered: 'LSDPC Estate, Ebute Metta, Glover Street, Lagos — Delivered to estate drop-off point (provide Block & Flat No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      deliveryDaysOfMonth: [13, 19],
      scheduledDeliveryDates: SCHEDULED_DELIVERY_DATES,
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: ESTIMATED_DELIVERY_LABEL,
      sortOrder: 2,
    },
    create: {
      tag: 'LSDPC',
      name: 'LSDPC Estate (Glover St, Ebute Metta)',
      state: 'Lagos',
      region: 'Glover Street, Ebute Metta',
      areasCovered: 'LSDPC Estate, Ebute Metta, Glover Street, Lagos — Delivered to estate drop-off point (provide Block & Flat No.)',
      isDelivering: true,
      isEstateScoped: true,
      deliveryFeeKobo: 0n,
      deliveryDaysOfMonth: [13, 19],
      scheduledDeliveryDates: SCHEDULED_DELIVERY_DATES,
      cutoffHoursBeforeDelivery: 72,
      estimatedDeliveryDays: ESTIMATED_DELIVERY_LABEL,
      sortOrder: 2,
    },
  })
  console.log(`  📍 Upserted estate delivery zones: AMITY, PRINDEX/Oakside & LSDPC (dates=${SCHEDULED_DELIVERY_DATES.join(', ')})`)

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
      defaultDeliveryZones: ['AMITY', 'PRINDEX', 'LSDPC'],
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
      defaultDeliveryZones: ['AMITY', 'PRINDEX', 'LSDPC'],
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
        'Fresh proteins, seafood, eggs, dairy, beverages, produce, grains, oils, and pantry staples delivered on your estate’s scheduled drop days.',
      iconName: 'ShoppingBag',
      sortOrder: 0,
      status: GoalPublishStatus.PUBLISHED,
    },
    create: {
      slug: 'market',
      title: 'Market & Foodstuff',
      description:
        'Fresh proteins, seafood, eggs, dairy, beverages, produce, grains, oils, and pantry staples delivered on your estate’s scheduled drop days.',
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

  // 4. Upsert all Kitovu Foodstuff Offerings (updating prices & media if already present)
  let createdCount = 0
  let updatedCount = 0
  let priceChangedCount = 0
  const activeOfferingIds: number[] = []

  for (const [idx, item] of KITOVU_ITEMS.entries()) {
    const existing = await client.upward_offering.findFirst({
      where: {
        vendorId: kitovuVendor.id,
        title: { equals: item.product, mode: 'insensitive' },
      },
    })

    const imageUrl = PRODUCT_IMAGES[item.imageKey]

    let offeringId: number
    if (existing) {
      if (Number(existing.price) !== item.price) {
        priceChangedCount++
        console.log(`    ₦ Price updated: "${item.product}" ₦${existing.price} → ₦${item.price}`)
      }
      await client.upward_offering.update({
        where: { id: existing.id },
        data: {
          title: item.product,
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
          deliveryZones: ['AMITY', 'PRINDEX', 'LSDPC'],
          status: GoalPublishStatus.PUBLISHED,
          isFeatured: idx < 8,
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
          deliveryZones: ['AMITY', 'PRINDEX', 'LSDPC'],
          leadTimeDays: 3,
          status: GoalPublishStatus.PUBLISHED,
          isFeatured: idx < 8,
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
          isRecommended: idx < 10,
          relevanceScore: Math.max(30, 100 - idx),
          sortOrder: idx + 1,
        },
      })
    } else {
      await client.upward_goal_offering.update({
        where: { id: existingLink.id },
        data: {
          isRecommended: idx < 10,
          relevanceScore: Math.max(30, 100 - idx),
          sortOrder: idx + 1,
        },
      })
    }
  }

  // 5. Remove or archive any previous Kitovu offerings NOT in this list (safely preserving ordered items)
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
    `✅ Kitovu Market seed complete! Created ${createdCount}, updated ${updatedCount} (${priceChangedCount} price changes) across ${KITOVU_ITEMS.length} items. Cleaned up ${deletedOld} deleted, ${archivedOld} archived old offerings.`,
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
