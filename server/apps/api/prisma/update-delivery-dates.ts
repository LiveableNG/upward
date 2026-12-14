import * as fs from 'fs'
import * as path from 'path'
import { PrismaClient } from '@prisma/client'

// Load server/apps/api/.env only for variables not already provided in the shell environment
// Usage: DATABASE_URL="..." npx ts-node prisma/update-delivery-dates.ts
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
  datasources: { db: { url: process.env.DATABASE_URL } },
  log: ['error', 'warn'],
})

// Explicit upcoming delivery cycles (YYYY-MM-DD in Africa/Lagos):
// - Last Saturday of January 2027: 2027-01-30
// - First Saturday of February 2027: 2027-02-06
const NEXT_SCHEDULED_DELIVERY_DATES = ['2027-01-30', '2027-02-06']
const NEXT_ESTIMATED_DELIVERY_LABEL = 'Sat, Jan 30 & Sat, Feb 6, 2027 (72h cutoff)'
const CUTOFF_HOURS = 72

async function main() {
  const maskedUrl = process.env.DATABASE_URL!.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:***@')
  console.log(`📅 Updating explicit delivery dates in-place on: ${maskedUrl}`)
  console.log(`   Target dates: [${NEXT_SCHEDULED_DELIVERY_DATES.join(', ')}] (cutoff=${CUTOFF_HOURS}h)`)

  const result = await prisma.upward_commerce_delivery_zone.updateMany({
    where: { isDelivering: true },
    data: {
      scheduledDeliveryDates: NEXT_SCHEDULED_DELIVERY_DATES,
      cutoffHoursBeforeDelivery: CUTOFF_HOURS,
      estimatedDeliveryDays: NEXT_ESTIMATED_DELIVERY_LABEL,
    },
  })

  console.log(`✅ Updated ${result.count} active delivery zone(s) in-place. Existing orders were NOT modified.`)
}

main()
  .catch((err) => {
    console.error('❌ Failed to update delivery dates:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
