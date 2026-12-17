import * as fs from 'fs'
import * as path from 'path'
import * as crypto from 'crypto'
import { PrismaClient } from '@prisma/client'
import { EncryptionService } from '../src/shared/infrastructure/common/encryption.service'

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
  console.error('DATABASE_URL is not set. Configure server/apps/api/.env or pass DATABASE_URL.')
  process.exit(1)
}

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
  log: ['error', 'warn'],
})

const encryption = new EncryptionService()

async function upsertCompany(params: {
  platformId: number
  externalCompanyId: string
  name: string
  address: string
  email: string
}) {
  const emailHash = encryption.hash(params.email)
  const nameHash = encryption.hash(params.name)

  return prisma.upward_company.upsert({
    where: { emailHash },
    update: {
      name: encryption.encrypt(params.name),
      address: encryption.encrypt(params.address),
      email: encryption.encrypt(params.email),
      nameHash,
      platformId: params.platformId,
      externalCompanyId: params.externalCompanyId,
      collectRentEnabled: true,
    },
    create: {
      name: encryption.encrypt(params.name),
      address: encryption.encrypt(params.address),
      email: encryption.encrypt(params.email),
      emailHash,
      nameHash,
      platformId: params.platformId,
      externalCompanyId: params.externalCompanyId,
      collectRentEnabled: true,
    },
  })
}

async function upsertManager(params: {
  companyId: number
  firstName: string
  lastName: string
  email: string
}) {
  const emailHash = encryption.hash(params.email)

  return prisma.upward_manager.upsert({
    where: { emailHash },
    update: {
      companyId: params.companyId,
      firstName: encryption.encrypt(params.firstName),
      lastName: encryption.encrypt(params.lastName),
      email: encryption.encrypt(params.email),
      firstNameHash: encryption.hash(params.firstName),
      lastNameHash: encryption.hash(params.lastName),
    },
    create: {
      companyId: params.companyId,
      firstName: encryption.encrypt(params.firstName),
      lastName: encryption.encrypt(params.lastName),
      email: encryption.encrypt(params.email),
      emailHash,
      firstNameHash: encryption.hash(params.firstName),
      lastNameHash: encryption.hash(params.lastName),
    },
  })
}

async function upsertConnectCode(params: {
  companyId: number
  code: string
  linkToken: string
  label: string
  isActive: boolean
  expiresAt: Date | null
}) {
  return prisma.upward_company_connect_code.upsert({
    where: { code: params.code },
    update: {
      companyId: params.companyId,
      linkToken: params.linkToken,
      label: params.label,
      isActive: params.isActive,
      expiresAt: params.expiresAt,
    },
    create: {
      companyId: params.companyId,
      code: params.code,
      linkToken: params.linkToken,
      label: params.label,
      isActive: params.isActive,
      expiresAt: params.expiresAt,
    },
  })
}

async function main() {
  const rawPlatformApiKey = 'gt-dev-api-key'
  const hashedPlatformApiKey = crypto
    .createHash('sha256')
    .update(rawPlatformApiKey)
    .digest('hex')

  // Migrate legacy unhashed seed key if present so we don't duplicate the platform row
  const legacyPlatform = await prisma.upward_platform.findUnique({
    where: { apiKey: rawPlatformApiKey },
  })
  if (legacyPlatform) {
    await prisma.upward_platform.update({
      where: { id: legacyPlatform.id },
      data: { apiKey: hashedPlatformApiKey },
    })
  }

  const platform = await prisma.upward_platform.upsert({
    where: { apiKey: hashedPlatformApiKey },
    update: {
      name: 'Good Tenant',
      webhookUrl: 'http://localhost:8000/webhooks/upward',
    },
    create: {
      apiKey: hashedPlatformApiKey,
      name: 'Good Tenant',
      webhookUrl: 'http://localhost:8000/webhooks/upward',
    },
  })

  const lsdpc = await upsertCompany({
    platformId: platform.id,
    externalCompanyId: '75',
    name: 'LSDPC',
    address: 'Ilupeju, Lagos',
    email: 'estates@lsdpc.test',
  })

  const megaman = await upsertCompany({
    platformId: platform.id,
    externalCompanyId: '76',
    name: 'Mega Man Estates',
    address: 'Lekki Phase 1, Lagos',
    email: 'estates@megaman.test',
  })

  await upsertManager({
    companyId: lsdpc.id,
    firstName: 'Tunde',
    lastName: 'Bakare',
    email: 'tunde.bakare@lsdpc.test',
  })

  await upsertManager({
    companyId: megaman.id,
    firstName: 'Amaka',
    lastName: 'Nwosu',
    email: 'amaka@megaman.test',
  })

  const lsdpcActive = await upsertConnectCode({
    companyId: lsdpc.id,
    code: 'LSDPC01',
    linkToken: 'lsdpc-estate-link',
    label: 'LSDPC Primary Estate Code',
    isActive: true,
    expiresAt: null,
  })

  const lsdpcExpired = await upsertConnectCode({
    companyId: lsdpc.id,
    code: 'LSDPCOLD',
    linkToken: 'lsdpc-expired-link',
    label: 'LSDPC Expired Code',
    isActive: true,
    expiresAt: new Date('2025-01-01T00:00:00.000Z'),
  })

  const megamanActive = await upsertConnectCode({
    companyId: megaman.id,
    code: 'MEGA01',
    linkToken: 'megaman-estate-link',
    label: 'Mega Man Primary Estate Code',
    isActive: true,
    expiresAt: null,
  })

  console.log('Seeded test companies & estate connect codes:')
  console.log(`- Platform: ${platform.name} (id=${platform.id}, x-api-key=${rawPlatformApiKey})`)
  console.log(`- LSDPC (${lsdpc.uuid}):`)
  console.log(`    Active code:  ${lsdpcActive.code} | Link token: ${lsdpcActive.linkToken}`)
  console.log(`    Expired code: ${lsdpcExpired.code} | Link token: ${lsdpcExpired.linkToken}`)
  console.log(`- Mega Man Estates (${megaman.uuid}):`)
  console.log(`    Active code:  ${megamanActive.code} | Link token: ${megamanActive.linkToken}`)
}

main()
  .catch((err) => {
    console.error('Seed failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
