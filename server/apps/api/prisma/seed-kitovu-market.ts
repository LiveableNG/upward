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

const PRODUCT_IMAGES: Record<string, string> = {
  chicken_laps: "https://api.openverse.org/v1/images/53b71742-579e-4899-a021-1e895ba1b07a/thumb/",
  chicken_orobo: "https://api.openverse.org/v1/images/92e629ad-d33e-4483-affc-86ff5cfd2622/thumb/",
  chicken_wings: "https://api.openverse.org/v1/images/0d34ad9d-a543-455d-abe4-bb134a0d1ded/thumb/",
  chicken_drumsticks: "https://api.openverse.org/v1/images/a9cb00f3-44cf-48e4-9a85-38c4ddae9f29/thumb/",
  whole_chicken: "https://api.openverse.org/v1/images/093f5f90-a87a-4e10-9ae8-adc8ad971d80/thumb/",
  turkey: "https://api.openverse.org/v1/images/77d6c2f5-db66-436e-a098-7ac513d8ab5c/thumb/",
  beef: "https://api.openverse.org/v1/images/3049a280-8495-4a17-b9ac-bfd6ec956440/thumb/",
  goat_meat: "https://api.openverse.org/v1/images/f47a52a8-13c1-431f-853d-504ccae1be0f/thumb/",
  ram_meat: "https://api.openverse.org/v1/images/0b34d91d-b1f2-49b8-bf63-fc75be0fbc5d/thumb/",
  pork: "https://api.openverse.org/v1/images/e7b65e65-d4f5-47e7-ba2d-881f85ff8583/thumb/",
  snails: "https://api.openverse.org/v1/images/90b96a8e-6986-4db0-aec3-0f15b0e866ea/thumb/",
  mackerel: "https://api.openverse.org/v1/images/eb298329-dd5a-4d3e-b806-528896ebb1ab/thumb/",
  croaker: "https://api.openverse.org/v1/images/a2eb4319-1f97-4f3d-9b8e-467b96aeeb6f/thumb/",
  hake: "https://api.openverse.org/v1/images/bccfca37-bf21-4b52-b0df-a48522a48a93/thumb/",
  sardines: "https://api.openverse.org/v1/images/91a6e17e-f681-4e44-92cc-7c7e012942c4/thumb/",
  crayfish: "https://api.openverse.org/v1/images/3b5e9f4f-92dc-4ec1-8c2c-581e4cd9744f/thumb/",
  prawns: "https://api.openverse.org/v1/images/be18b833-4afa-4399-b69a-726b4cee43cd/thumb/",
  salmon: "https://api.openverse.org/v1/images/36054d4e-3280-4862-bb34-4d342013e4c4/thumb/",
  tuna: "https://api.openverse.org/v1/images/b0cd82fd-d831-4d17-b759-b16b49673b4f/thumb/",
  eggs_medium: "https://api.openverse.org/v1/images/71e57f71-8b8f-4182-af1f-e28fec7dfe94/thumb/",
  eggs_big: "https://api.openverse.org/v1/images/a54f808c-471a-4b4b-87e5-e66e803cd491/thumb/",
  cheddar: "https://api.openverse.org/v1/images/12bbbd1a-403f-4f3e-b50a-99dcefb878e5/thumb/",
  margarine: "https://api.openverse.org/v1/images/e243c4a5-43b8-4697-90a5-defa1a9c75eb/thumb/",
  milk_powder: "https://api.openverse.org/v1/images/88756f42-1398-4568-b5b4-4b1c1eba2e4c/thumb/",
  evaporated_milk: "https://api.openverse.org/v1/images/6fb6c258-da81-4079-8208-55be2eb878b0/thumb/",
  milo: "https://api.openverse.org/v1/images/e2ae0b4b-3809-4f1c-80b2-a576a8224af4/thumb/",
  bournvita: "https://api.openverse.org/v1/images/f6243647-638e-462a-9751-758e5b4af8b0/thumb/",
  malt_cans: "https://api.openverse.org/v1/images/4b3fe7fa-51c0-4566-a6e6-5cc06c99a613/thumb/",
  fruit_juice: "https://api.openverse.org/v1/images/80caec7c-daef-4da3-afb4-020601caabf4/thumb/",
  tomatoes_kg: "https://api.openverse.org/v1/images/2a5e231e-b2b2-4d03-a42c-60cefaa5aeb4/thumb/",
  tomatoes_basket: "https://api.openverse.org/v1/images/9f67b513-4774-4155-89c3-d4f5b29f3a49/thumb/",
  pepper_rodo: "https://api.openverse.org/v1/images/2da1d692-bc8c-4e56-ab4e-c9618b2cea0d/thumb/",
  pepper_tatashe: "https://api.openverse.org/v1/images/81dd616e-ad30-4985-9912-193d81aad66a/thumb/",
  pepper_shombo: "https://api.openverse.org/v1/images/0eefc03c-1e32-4fbd-9f08-386b0c9feedb/thumb/",
  pepper_mixed: "https://api.openverse.org/v1/images/0f961a3f-de39-46f0-a5b2-f7b521135fa4/thumb/",
  onions: "https://api.openverse.org/v1/images/64fe07b6-89e0-41f4-a424-dc6275f76e79/thumb/",
  yam: "https://api.openverse.org/v1/images/44406452-8eeb-43bb-915a-9c7b6c139549/thumb/",
  potatoes: "https://api.openverse.org/v1/images/5265d52f-4490-44b7-ae22-258608223634/thumb/",
  rice: "https://api.openverse.org/v1/images/c09bdca0-ae11-47f1-8d56-2e784eaa060c/thumb/",
  honey_beans: "https://api.openverse.org/v1/images/75f74f01-82f2-4c23-b902-cd6936008f89/thumb/",
  white_beans: "https://api.openverse.org/v1/images/317961a0-705a-4d97-b841-cc50a424e952/thumb/",
  garri: "https://api.openverse.org/v1/images/c6fb0145-9a78-48b3-8aae-425fc0b0bcfe/thumb/",
  semo: "https://api.openverse.org/v1/images/032a5dd8-521d-4a64-96d9-3c03fbb1b21e/thumb/",
  spaghetti: "https://api.openverse.org/v1/images/f6fb1f33-2b2a-4526-b0f2-f457391024fe/thumb/",
  noodles: "https://api.openverse.org/v1/images/639dce4f-7985-461e-ad29-534cf5d2ea42/thumb/",
  veg_oil: "https://api.openverse.org/v1/images/252c0e14-b0b3-4565-ab9e-4e7bda82b81a/thumb/",
  palm_oil: "https://api.openverse.org/v1/images/beab90f7-60cb-4300-912c-6afc1e7fe393/thumb/",
  tomato_paste: "https://api.openverse.org/v1/images/17d20a2c-0bb4-4fbc-949c-681daf8c8a65/thumb/",
  seasoning_cubes: "https://api.openverse.org/v1/images/7e5b88dc-3591-4d70-95f2-856c2f15fecb/thumb/",
  salt: "https://api.openverse.org/v1/images/16ffaec2-a6e3-406f-a428-e6f69f3933ca/thumb/",
  curry: "https://api.openverse.org/v1/images/24ec0715-1f18-46ce-87e8-0e78e007a33e/thumb/",
  thyme: "https://api.openverse.org/v1/images/afda4622-140b-4e3e-b3d1-af02b45104dc/thumb/",
  mayonnaise: "https://api.openverse.org/v1/images/fe60ae41-b0fb-410a-bde0-7db7e73b8e74/thumb/",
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
  { subcategory: 'Poultry & meat', product: 'Frozen chicken laps', packSize: 'Carton (10kg)', price: 53100, imageKey: 'chicken_laps' },
  { subcategory: 'Poultry & meat', product: 'Chicken laps, Orobo (hard)', packSize: 'Carton (10kg)', price: 51100, imageKey: 'chicken_orobo' },
  { subcategory: 'Poultry & meat', product: 'Frozen chicken laps, half carton', packSize: 'Half carton (5kg)', price: 26500, imageKey: 'chicken_laps' },
  { subcategory: 'Poultry & meat', product: 'Chicken wings', packSize: 'Carton (10kg)', price: 56000, imageKey: 'chicken_wings' },
  { subcategory: 'Poultry & meat', product: 'Chicken drumsticks', packSize: 'Carton (10kg)', price: 57900, imageKey: 'chicken_drumsticks' },
  { subcategory: 'Poultry & meat', product: 'Whole chicken, frozen (2–2.2kg)', packSize: 'Per bird', price: 11500, imageKey: 'whole_chicken' },
  { subcategory: 'Poultry & meat', product: 'Turkey, frozen', packSize: 'Carton', price: 82100, imageKey: 'turkey' },
  { subcategory: 'Poultry & meat', product: 'Turkey, frozen, half carton', packSize: 'Half carton', price: 41000, imageKey: 'turkey' },
  { subcategory: 'Poultry & meat', product: 'Beef', packSize: 'Per kg', price: 8600, imageKey: 'beef' },
  { subcategory: 'Poultry & meat', product: 'Goat meat', packSize: 'Per kg', price: 9500, imageKey: 'goat_meat' },
  { subcategory: 'Poultry & meat', product: 'Ram meat', packSize: 'Per kg', price: 10500, imageKey: 'ram_meat' },
  { subcategory: 'Poultry & meat', product: 'Pork', packSize: 'Per kg', price: 5700, imageKey: 'pork' },
  { subcategory: 'Poultry & meat', product: 'Snails, jumbo (live)', packSize: 'Per snail', price: 3000, imageKey: 'snails' },

  // Fish & seafood
  { subcategory: 'Fish & seafood', product: 'Titus (mackerel), frozen (Per kg)', packSize: 'Per kg', price: 8600, imageKey: 'mackerel' },
  { subcategory: 'Fish & seafood', product: 'Titus (mackerel), frozen (Carton)', packSize: 'Carton (~20kg)', price: 132300, imageKey: 'mackerel' },
  { subcategory: 'Fish & seafood', product: 'Croaker fish, frozen', packSize: 'Carton (20kg)', price: 106200, imageKey: 'croaker' },
  { subcategory: 'Fish & seafood', product: 'Hake (panla), frozen', packSize: 'Carton', price: 58800, imageKey: 'hake' },
  { subcategory: 'Fish & seafood', product: 'Titus sardines', packSize: 'Carton (50 × 125g)', price: 77600, imageKey: 'sardines' },
  { subcategory: 'Fish & seafood', product: 'Crayfish', packSize: 'Paint bucket', price: 12700, imageKey: 'crayfish' },
  { subcategory: 'Fish & seafood', product: 'Shrimps / prawns', packSize: 'Per kg', price: 9100, imageKey: 'prawns' },
  { subcategory: 'Fish & seafood', product: 'Salmon fillet', packSize: 'Per kg', price: 38600, imageKey: 'salmon' },
  { subcategory: 'Fish & seafood', product: 'Tuna chunks in sunflower oil, Princes', packSize: 'Carton (12 × 145g)', price: 39500, imageKey: 'tuna' },

  // Eggs, dairy & spreads
  { subcategory: 'Eggs, dairy & spreads', product: 'Eggs, medium', packSize: 'Crate (30)', price: 5400, imageKey: 'eggs_medium' },
  { subcategory: 'Eggs, dairy & spreads', product: 'Eggs, big', packSize: 'Crate (30)', price: 5900, imageKey: 'eggs_big' },
  { subcategory: 'Eggs, dairy & spreads', product: 'Cheddar cheese, Emborg', packSize: '200g block', price: 11500, imageKey: 'cheddar' },
  { subcategory: 'Eggs, dairy & spreads', product: 'Blue Band margarine', packSize: '900g tub', price: 7500, imageKey: 'margarine' },

  // Milk & beverages
  { subcategory: 'Milk & beverages', product: 'Peak milk powder refill', packSize: '900g', price: 10100, imageKey: 'milk_powder' },
  { subcategory: 'Milk & beverages', product: 'Dano milk powder refill', packSize: '320g', price: 3700, imageKey: 'milk_powder' },
  { subcategory: 'Milk & beverages', product: 'Peak full cream milk powder sachets (14g)', packSize: 'Carton (210 sachets)', price: 25400, imageKey: 'milk_powder' },
  { subcategory: 'Milk & beverages', product: 'Peak evaporated milk, full cream (160g tin)', packSize: 'Carton (24 tins)', price: 23700, imageKey: 'evaporated_milk' },
  { subcategory: 'Milk & beverages', product: 'Peak filled evaporated milk (150g tin)', packSize: 'Carton (24 tins)', price: 16000, imageKey: 'evaporated_milk' },
  { subcategory: 'Milk & beverages', product: 'Hollandia evaporated milk, full cream (50g)', packSize: 'Carton (48 × 50g)', price: 10500, imageKey: 'evaporated_milk' },
  { subcategory: 'Milk & beverages', product: 'Hollandia evaporated milk, full cream (120g)', packSize: 'Carton (24 × 120g)', price: 10900, imageKey: 'evaporated_milk' },
  { subcategory: 'Milk & beverages', product: 'Milo (Refill pack)', packSize: 'Refill pack', price: 3200, imageKey: 'milo' },
  { subcategory: 'Milk & beverages', product: 'Milo (Tin)', packSize: 'Tin', price: 4700, imageKey: 'milo' },
  { subcategory: 'Milk & beverages', product: 'Bournvita (Refill pack)', packSize: 'Refill pack', price: 3100, imageKey: 'bournvita' },
  { subcategory: 'Milk & beverages', product: 'Bournvita (Jar)', packSize: 'Jar', price: 4500, imageKey: 'bournvita' },
  { subcategory: 'Milk & beverages', product: 'Ovaltine', packSize: 'Refill pack', price: 3000, imageKey: 'bournvita' },
  { subcategory: 'Milk & beverages', product: 'Maltina, cans', packSize: 'Carton (24 × 33cl)', price: 14100, imageKey: 'malt_cans' },
  { subcategory: 'Milk & beverages', product: 'Malta Guinness, cans', packSize: 'Carton (24 × 33cl)', price: 15700, imageKey: 'malt_cans' },
  { subcategory: 'Milk & beverages', product: 'Chivita Exotic fruit juice', packSize: '1 litre pack', price: 1800, imageKey: 'fruit_juice' },

  // Fresh produce
  { subcategory: 'Fresh produce', product: 'Fresh tomatoes (Per kg)', packSize: 'Per kg', price: 900, imageKey: 'tomatoes_kg' },
  { subcategory: 'Fresh produce', product: 'Fresh tomatoes, round (Big basket)', packSize: 'Big basket', price: 46300, imageKey: 'tomatoes_basket' },
  { subcategory: 'Fresh produce', product: 'Pepper, rodo (scotch bonnet)', packSize: 'Per kg', price: 1500, imageKey: 'pepper_rodo' },
  { subcategory: 'Fresh produce', product: 'Pepper, tatashe (red bell)', packSize: 'Per kg', price: 2900, imageKey: 'pepper_tatashe' },
  { subcategory: 'Fresh produce', product: 'Pepper, shombo (long red)', packSize: 'Per kg', price: 2300, imageKey: 'pepper_shombo' },
  { subcategory: 'Fresh produce', product: 'Pepper, mixed (Big bag)', packSize: 'Big bag', price: 109600, imageKey: 'pepper_mixed' },
  { subcategory: 'Fresh produce', product: 'Pepper, mixed (Medium bag)', packSize: 'Medium bag', price: 46300, imageKey: 'pepper_mixed' },
  { subcategory: 'Fresh produce', product: 'Onions, white (Per kg)', packSize: 'Per kg', price: 2500, imageKey: 'onions' },
  { subcategory: 'Fresh produce', product: 'Onions (Paint bucket)', packSize: 'Paint bucket', price: 9700, imageKey: 'onions' },
  { subcategory: 'Fresh produce', product: 'Onions (Quarter bag)', packSize: 'Quarter bag', price: 69800, imageKey: 'onions' },
  { subcategory: 'Fresh produce', product: 'Yam', packSize: 'Per tuber (medium)', price: 2300, imageKey: 'yam' },
  { subcategory: 'Fresh produce', product: 'Irish potatoes', packSize: 'Big basket', price: 40800, imageKey: 'potatoes' },

  // Rice, beans & grains
  { subcategory: 'Rice, beans & grains', product: 'Rice, Royal Stallion (short grain)', packSize: '50kg bag', price: 53600, imageKey: 'rice' },
  { subcategory: 'Rice, beans & grains', product: "Rice, Mama's Pride (long grain)", packSize: '50kg bag', price: 84700, imageKey: 'rice' },
  { subcategory: 'Rice, beans & grains', product: 'Honey beans (oloyin)', packSize: '50kg bag', price: 81900, imageKey: 'honey_beans' },
  { subcategory: 'Rice, beans & grains', product: 'Brown beans', packSize: '50kg bag', price: 73000, imageKey: 'honey_beans' },
  { subcategory: 'Rice, beans & grains', product: 'White beans', packSize: '50kg bag', price: 73000, imageKey: 'white_beans' },
  { subcategory: 'Rice, beans & grains', product: 'Garri, white', packSize: '50kg bag', price: 22500, imageKey: 'garri' },
  { subcategory: 'Rice, beans & grains', product: 'Honeywell semo', packSize: '5kg', price: 7100, imageKey: 'semo' },

  // Pasta & noodles
  { subcategory: 'Pasta & noodles', product: 'Spaghetti, Bonita', packSize: '500g pack', price: 1100, imageKey: 'spaghetti' },
  { subcategory: 'Pasta & noodles', product: 'Spaghetti, Golden Penny', packSize: 'Carton (20 × 500g)', price: 24400, imageKey: 'spaghetti' },
  { subcategory: 'Pasta & noodles', product: 'Indomie noodles 120g', packSize: 'Carton', price: 13900, imageKey: 'noodles' },

  // Oils
  { subcategory: 'Oils', product: 'Vegetable oil, local (25 litres)', packSize: '25 litres', price: 59300, imageKey: 'veg_oil' },
  { subcategory: 'Oils', product: 'Vegetable oil, local (5 litres)', packSize: '5 litres', price: 10700, imageKey: 'veg_oil' },
  { subcategory: 'Oils', product: 'Palm oil, local (5 litres)', packSize: '5 litres', price: 8400, imageKey: 'palm_oil' },
  { subcategory: 'Oils', product: "Devon King's vegetable oil", packSize: '5 litres', price: 9400, imageKey: 'veg_oil' },

  // Seasoning, tomato paste & condiments
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Tomato paste, Gino sachets', packSize: 'Carton (50 × 70g)', price: 11200, imageKey: 'tomato_paste' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Tin tomato paste, Gino 400g', packSize: 'Carton (24 × 400g)', price: 29200, imageKey: 'tomato_paste' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Gino Party Jollof tomato seasoning mix', packSize: 'Carton (50 × 65g)', price: 7900, imageKey: 'tomato_paste' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Knorr chicken seasoning cubes', packSize: 'Half carton (7 packs × 50 cubes)', price: 14100, imageKey: 'seasoning_cubes' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Dangote salt', packSize: 'Half bag (10 × 1kg)', price: 3900, imageKey: 'salt' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Gino curry powder (4g sachets)', packSize: 'Half carton (100 sachets)', price: 4500, imageKey: 'curry' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Gino dried thyme (sachets)', packSize: 'Half carton (100 sachets)', price: 6500, imageKey: 'thyme' },
  { subcategory: 'Seasoning, tomato paste & condiments', product: 'Bama mayonnaise', packSize: 'Carton (12 × 810ml)', price: 47000, imageKey: 'mayonnaise' },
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

    const imageUrl = PRODUCT_IMAGES[item.imageKey]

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
      // Refresh primary product image to the newly curated product-specific photo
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
