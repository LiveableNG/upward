import * as fs from 'fs'
import * as path from 'path'
import { PrismaClient } from '@prisma/client'

// Load server/apps/api/.env only for variables not already provided in the shell environment
// so callers can target any DB with: DATABASE_URL="..." pnpm seed:estate-delivery-days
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

if (!process.env.DATABASE_URL) {
  console.error('❌ DATABASE_URL is not set. Pass DATABASE_URL or configure server/apps/api/.env.')
  process.exit(1)
}

const prisma = new PrismaClient({
  datasources: {
    db: { url: process.env.DATABASE_URL },
  },
  log: ['error', 'warn'],
})

interface EstateScheduleSeed {
  tag: string
  matchKeyword: string
  name: string
  state: string
  region: string
  areasCovered: string
  deliveryDaysOfMonth: number[]
  cutoffHoursBeforeDelivery: number
  estimatedDeliveryDays: string
  sortOrder: number
}

const ESTATE_SCHEDULES: EstateScheduleSeed[] = [
  {
    tag: 'AMITY',
    matchKeyword: 'amity',
    name: 'Amity Estate (2 Funsho St Link, Iwaya, Yaba)',
    state: 'Lagos',
    region: '2 Funsho Street Link, Iwaya, Yaba',
    areasCovered: '2 Funsho Street Link, Iwaya, Yaba — Delivered to estate drop-off point (provide Apartment / Room No.)',
    deliveryDaysOfMonth: [13, 19],
    cutoffHoursBeforeDelivery: 72,
    estimatedDeliveryDays: '13th & 19th of every month (72h cutoff)',
    sortOrder: 0,
  },
  {
    tag: 'PRINDEX',
    matchKeyword: 'prindex',
    name: 'Oakside Apartments (51 Club Rd, Yabatech GRA)',
    state: 'Lagos',
    region: '51 Club Road, Yabatech GRA',
    areasCovered: '51 Club Road, Yabatech GRA — Delivered to estate drop-off point (provide Apartment / Room No.)',
    deliveryDaysOfMonth: [13, 19],
    cutoffHoursBeforeDelivery: 72,
    estimatedDeliveryDays: '13th & 19th of every month (72h cutoff)',
    sortOrder: 1,
  },
  {
    tag: 'LSDPC',
    matchKeyword: 'lsdpc',
    name: 'LSDPC Estate (Glover St, Ebute Metta)',
    state: 'Lagos',
    region: 'Glover Street, Ebute Metta',
    areasCovered: 'LSDPC Estate, Ebute Metta, Glover Street, Lagos — Delivered to estate drop-off point (provide Block & Flat No.)',
    deliveryDaysOfMonth: [13, 19],
    cutoffHoursBeforeDelivery: 72,
    estimatedDeliveryDays: '13th & 19th of every month (72h cutoff)',
    sortOrder: 2,
  },
]

async function main() {
  const maskedUrl = process.env.DATABASE_URL!.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:***@')
  console.log(`🌱 Resetting & seeding estate delivery zones on: ${maskedUrl}`)

  await prisma.$transaction(async (tx) => {
    const deleted = await tx.upward_commerce_delivery_zone.deleteMany({})
    console.log(`  🗑️  Cleared ${deleted.count} existing delivery zone(s)`)

    for (const seed of ESTATE_SCHEDULES) {
      const created = await tx.upward_commerce_delivery_zone.create({
        data: {
          tag: seed.tag,
          name: seed.name,
          state: seed.state,
          region: seed.region,
          areasCovered: seed.areasCovered,
          isDelivering: true,
          isEstateScoped: true,
          deliveryFeeKobo: 0n,
          deliveryDaysOfMonth: seed.deliveryDaysOfMonth,
          cutoffHoursBeforeDelivery: seed.cutoffHoursBeforeDelivery,
          estimatedDeliveryDays: seed.estimatedDeliveryDays,
          sortOrder: seed.sortOrder,
        },
      })
      console.log(
        `  ✅ Created "${created.name}" (tag=${created.tag}): days=[${created.deliveryDaysOfMonth.join(', ')}], cutoff=${created.cutoffHoursBeforeDelivery}h`,
      )
    }

    const estateTags = ESTATE_SCHEDULES.map((s) => s.tag)
    const updatedVendors = await tx.upward_commerce_vendor.updateMany({
      data: {
        defaultDeliveryCoverage: 'REGIONAL_ZONES',
        defaultDeliveryZones: estateTags,
      },
    })
    const updatedOfferings = await tx.upward_offering.updateMany({
      data: {
        deliveryCoverageType: 'REGIONAL_ZONES',
        deliveryZones: estateTags,
      },
    })
    console.log(
      `  🔗 Scoped ${updatedVendors.count} vendor(s) and ${updatedOfferings.count} offering(s) (packages, services & products) exclusively to [${estateTags.join(', ')}]`,
    )
  })

  console.log('✨ Delivery zones reset and seeded successfully.')
}

main()
  .catch((err) => {
    console.error('❌ Failed to seed estate delivery schedules:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
