import { BadRequestException } from '@nestjs/common'
import { SingleInviteUseCase, InviteRequest } from '@application/use-cases/external/single-invite.use-case'
import { UserRepository } from '@domains/users/user.repository'
import {
  CompanyRepository,
  ManagerRepository,
  CompanyUserRepository,
} from '@domains/companies/company.repository'
import {
  PropertyRepository,
  LocationRepository,
} from '@domains/companies/property.repository'
import { PrismaService } from '@shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '@shared/infrastructure/common/encryption.service'
import { NotificationService } from '@shared/infrastructure/common/notification.service'
import { VERIFICATION_TOKEN_REPOSITORY, VerificationTokenRepository } from '@domains/auth/verification-token.repository'
import { IPaymentGateway } from '@domains/payments/payment.repository'
import { RentalPeriodService } from '@application/services/rental-period.service'
import { SyncUserSequenceChannelUseCase } from '@application/use-cases/sequence/sync-user-sequence-channel.use-case'

// ─── Helpers ────────────────────────────────────────────────────────────────

const makeUser = (overrides: Partial<any> = {}) => ({
  id: 1,
  uuid: 'user-uuid-001',
  email: 'john.doe@example.com',
  firstName: 'John',
  lastName: 'Doe',
  phone: '08012345678',
  passwordHash: 'INVITED',
  isFromInvite: true,
  isFromWaitlist: false,
  emailHash: 'hash',
  firstNameHash: 'hash',
  lastNameHash: 'hash',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})

const makeCompany = (overrides: Partial<any> = {}) => ({
  id: 10,
  uuid: 'company-uuid-001',
  name: 'Acme Properties',
  address: '123 Victoria Island',
  platformId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})

const makeManager = (overrides: Partial<any> = {}) => ({
  id: 20,
  uuid: 'manager-uuid-001',
  companyId: 10,
  firstName: 'Grace',
  lastName: 'Adeyemi',
  email: 'grace@acme.com',
  phone: '08099887766',
  emailHash: 'hash',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})

const makeProperty = (overrides: Partial<any> = {}) => ({
  id: 30,
  uuid: 'property-uuid-001',
  userId: 1,
  companyId: 10,
  managerId: 20,
  locationId: 40,
  rentAmount: 500000,
  amountPaid: 0,
  amountRemaining: 0,
  rentEndDate: new Date('2026-12-31'),
  currency: 'NGN',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})

const makeLocation = (overrides: Partial<any> = {}) => ({
  id: 40,
  uuid: 'location-uuid-001',
  country: 'Nigeria',
  state: 'Lagos',
  area: 'Lekki',
  subarea: 'Phase 1',
  address: 'Plot 5, Lekki',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})

const makeCompanyUser = (overrides: Partial<any> = {}) => ({
  id: 50,
  companyId: 10,
  userId: 1,
  invitedAt: new Date(),
  ...overrides,
})

const validInviteRequest = (): any => ({
  company: {
    name: 'Acme Properties',
    address: '123 Victoria Island',
  },
  invite: {
    user: {
      email: 'john.doe@example.com',
      firstName: 'John',
      lastName: 'Doe',
      phone: '08012345678',
    },
    properties: [{
      location: {
        country: 'Nigeria',
        state: 'Lagos',
        area: 'Lekki',
        subarea: 'Phase 1',
        address: 'Plot 5, Lekki',
      },
      rent: {
        rentAmount: 500000,
        rentStartDate: '2026-01-01',
        rentEndDate: '2026-12-31',
      },
      manager: {
        firstName: 'Grace',
        lastName: 'Adeyemi',
        email: 'grace@acme.com',
        phone: '08099887766',
      },
    }],
  },
})

// ─── Test Suite ─────────────────────────────────────────────────────────────

describe('SingleInviteUseCase', () => {
  let useCase: SingleInviteUseCase
  let prisma: jest.Mocked<PrismaService>
  let encryption: jest.Mocked<EncryptionService>
  let userRepository: jest.Mocked<UserRepository>
  let companyRepository: jest.Mocked<CompanyRepository>
  let managerRepository: jest.Mocked<ManagerRepository>
  let companyUserRepository: jest.Mocked<CompanyUserRepository>
  let propertyRepository: jest.Mocked<PropertyRepository>
  let locationRepository: jest.Mocked<LocationRepository>
  let notificationService: jest.Mocked<NotificationService>
  let tokenRepository: jest.Mocked<VerificationTokenRepository>
  let paymentGateway: jest.Mocked<IPaymentGateway>
  let resolveDedicatedAccount: any
  let addManualAccountUseCase: any
  let eventBus: any
  let rentalPeriodService: RentalPeriodService
  let ingestExternalRentHistoryUseCase: any
  let syncUserSequenceChannelUseCase: any

  beforeEach(() => {
    prisma = {} as any
    encryption = { encrypt: jest.fn(), decrypt: jest.fn() } as any
    rentalPeriodService = new RentalPeriodService()
    ingestExternalRentHistoryUseCase = {
      execute: jest.fn().mockResolvedValue({
        success: true,
        recordsIngested: 0,
        propertyUuid: 'property-uuid-001',
      }),
    }

    userRepository = {
      findByEmail: jest.fn(),
      findByPhone: jest.fn(),
      findById: jest.fn(),
      findByUuid: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
    } as any

    companyRepository = {
      findById: jest.fn(),
      findByUuid: jest.fn(),
      findByName: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
    } as any

    managerRepository = {
      findById: jest.fn(),
      findByUuid: jest.fn(),
      findByEmail: jest.fn(),
      findByPhone: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
    } as any

    companyUserRepository = {
      findByCompanyAndUser: jest.fn(),
      findByUserId: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
    } as any

    propertyRepository = {
      findById: jest.fn(),
      findByUuid: jest.fn(),
      findByUserId: jest.fn().mockResolvedValue([]),
      findByPlatformUnit: jest.fn().mockResolvedValue(null),
      save: jest.fn(),
      update: jest.fn(),
    } as any

    locationRepository = {
      findById: jest.fn(),
      findByUuid: jest.fn(),
      findByAddress: jest.fn(),
      save: jest.fn(),
    } as any

    notificationService = {
      notifyUser: jest.fn(),
    } as any

    paymentGateway = {
      findOrCreateSubaccount: jest.fn().mockResolvedValue(null),
    } as any

    tokenRepository = {
      create: jest.fn(),
      findByToken: jest.fn(),
      findByIdentifier: jest.fn(),
      delete: jest.fn(),
      deleteOldTokens: jest.fn(),
    } as any

    resolveDedicatedAccount = {
      execute: jest.fn().mockResolvedValue({}),
    }

    addManualAccountUseCase = {
      execute: jest.fn().mockResolvedValue({}),
    }

    eventBus = {
      publish: jest.fn(),
    }

    syncUserSequenceChannelUseCase = {
      execute: jest.fn().mockResolvedValue({}),
    }

    useCase = new SingleInviteUseCase(
      prisma,
      encryption,
      userRepository,
      companyRepository,
      managerRepository,
      companyUserRepository,
      propertyRepository,
      locationRepository,
      tokenRepository,
      paymentGateway,
      notificationService,
      resolveDedicatedAccount,
      addManualAccountUseCase,
      eventBus,
      rentalPeriodService,
      ingestExternalRentHistoryUseCase,
      syncUserSequenceChannelUseCase,
    )
  })

  // ── execute() ─────────────────────────────────────────────────────────────

  describe('execute', () => {
    it('should return invite context with userId, managerId, companyId, userPropertyUuid, email and inviteLink', async () => {
      companyRepository.findByName.mockResolvedValue(null)
      companyRepository.save.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(null)
      managerRepository.save.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(null)
      userRepository.save.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      const result = await useCase.execute(validInviteRequest(), 99)

      expect(result).toMatchObject({
        userId: 'user-uuid-001',
        managerId: 'manager-uuid-001',
        companyId: 'company-uuid-001',
        userPropertyUuid: 'property-uuid-001',
        email: 'john.doe@example.com',
      })
      expect(result.inviteLink).toMatch(/\/invite\/[a-f0-9-]{36}/)
    })

    it('should work without a platformId', async () => {
      companyRepository.findByName.mockResolvedValue(null)
      companyRepository.save.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(null)
      managerRepository.save.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(null)
      userRepository.save.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      const result = await useCase.execute(validInviteRequest())

      expect(result.userId).toBe('user-uuid-001')
    })
  })

  // ── Company Logic ─────────────────────────────────────────────────────────

  describe('Company resolution', () => {
    const setupHappyPath = () => {
      managerRepository.findByEmail.mockResolvedValue(null)
      managerRepository.save.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(null)
      userRepository.save.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)
    }

    it('should create a NEW company when none found by name', async () => {
      setupHappyPath()
      companyRepository.findByName.mockResolvedValue(null)
      companyRepository.save.mockResolvedValue(makeCompany() as any)

      await useCase.setupInviteContext(validInviteRequest(), 5)

      expect(companyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Acme Properties', platformId: 5 }),
      )
    })

    it('should find EXISTING company by uuid when provided', async () => {
      setupHappyPath()
      const existingCompany = makeCompany({ uuid: 'company-uuid-001' })
      companyRepository.findByUuid.mockResolvedValue(existingCompany as any)

      const payload: InviteRequest = { ...validInviteRequest() }
      payload.company = { uuid: 'company-uuid-001' }

      await useCase.setupInviteContext(payload)

      expect(companyRepository.findByUuid).toHaveBeenCalledWith('company-uuid-001')
      expect(companyRepository.save).not.toHaveBeenCalled()
    })

    it('should find EXISTING company by name when no id provided', async () => {
      setupHappyPath()
      const existingCompany = makeCompany()
      companyRepository.findByName.mockResolvedValue(existingCompany as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(companyRepository.findByName).toHaveBeenCalledWith('Acme Properties')
      expect(companyRepository.save).not.toHaveBeenCalled()
    })

    it('should update company fields when they differ from existing', async () => {
      setupHappyPath()
      const existingCompany = makeCompany({ name: 'Old Name', address: 'Old Address' })
      companyRepository.findByName.mockResolvedValue(existingCompany as any)
      companyRepository.update.mockResolvedValue(makeCompany() as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(companyRepository.update).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ address: '123 Victoria Island' }),
      )
    })

    it('should NOT update company if name and address are unchanged', async () => {
      setupHappyPath()
      const existingCompany = makeCompany({
        name: 'Acme Properties',
        address: '123 Victoria Island',
      })
      companyRepository.findByName.mockResolvedValue(existingCompany as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(companyRepository.update).not.toHaveBeenCalled()
    })

    it('should throw BadRequestException when company not found and no name provided', async () => {
      const payload: InviteRequest = { ...validInviteRequest() }
      payload.company = {}

      await expect(useCase.setupInviteContext(payload)).rejects.toThrow(BadRequestException)
    })

    it('should set platformId to null when no platformId provided and creating new company', async () => {
      setupHappyPath()
      companyRepository.findByName.mockResolvedValue(null)
      companyRepository.save.mockResolvedValue(makeCompany() as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(companyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ platformId: null }),
      )
    })
  })

  // ── Manager Logic ─────────────────────────────────────────────────────────

  describe('Manager resolution', () => {
    const setupCompany = () => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
    }
    const setupUser = () => {
      userRepository.findByEmail.mockResolvedValue(null)
      userRepository.save.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)
    }

    it('should create a NEW manager when not found by email', async () => {
      setupCompany()
      setupUser()
      managerRepository.findByEmail.mockResolvedValue(null)
      managerRepository.save.mockResolvedValue(makeManager() as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(managerRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: 'Grace',
          lastName: 'Adeyemi',
          email: 'grace@acme.com',
          companyId: 10,
        }),
      )
    })

    it('should find EXISTING manager by uuid when provided', async () => {
      setupCompany()
      setupUser()
      managerRepository.findByUuid.mockResolvedValue(makeManager() as any)

      const payload = validInviteRequest()
      payload.invite.properties[0].manager = { uuid: 'manager-uuid-001' }

      await useCase.setupInviteContext(payload)

      expect(managerRepository.findByUuid).toHaveBeenCalledWith('manager-uuid-001')
      expect(managerRepository.save).not.toHaveBeenCalled()
    })

    it('should find EXISTING manager by email when no id provided', async () => {
      setupCompany()
      setupUser()
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(managerRepository.findByEmail).toHaveBeenCalledWith('grace@acme.com')
      expect(managerRepository.save).not.toHaveBeenCalled()
    })

    it('should update manager when fields are provided and differ', async () => {
      setupCompany()
      setupUser()
      managerRepository.findByEmail.mockResolvedValue(makeManager({ phone: '0800000000' }) as any)
      managerRepository.update.mockResolvedValue(makeManager() as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(managerRepository.update).toHaveBeenCalledWith(
        20,
        expect.objectContaining({ phone: '08099887766' }),
      )
    })

    it('should throw BadRequestException when creating manager without required fields', async () => {
      setupCompany()
      setupUser()
      managerRepository.findByEmail.mockResolvedValue(null)

      const payload = validInviteRequest()
      payload.invite.properties[0].manager = { email: 'missing@fields.com' }

      await expect(useCase.setupInviteContext(payload)).rejects.toThrow(BadRequestException)
    })
  })

  // ── User Logic ─────────────────────────────────────────────────────────────

  describe('User resolution', () => {
    const setupCompanyAndManager = () => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
    }
    const setupProperty = () => {
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)
    }

    it('should create a new user when email not found', async () => {
      setupCompanyAndManager()
      setupProperty()
      userRepository.findByEmail.mockResolvedValue(null)
      userRepository.save.mockResolvedValue(makeUser() as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(userRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'john.doe@example.com',
          firstName: 'John',
          lastName: 'Doe',
          passwordHash: 'INVITED',
          isFromInvite: true,
        }),
      )
    })

    it('should reuse existing user when email already exists', async () => {
      setupCompanyAndManager()
      setupProperty()
      const existingUser = makeUser({ uuid: 'existing-user-uuid' })
      userRepository.findByEmail.mockResolvedValue(existingUser as any)

      const context = await useCase.setupInviteContext(validInviteRequest())

      expect(context.user.uuid).toBe('existing-user-uuid')
      expect(userRepository.save).not.toHaveBeenCalled()
    })

    it('should assign a generated UUID to new users', async () => {
      setupCompanyAndManager()
      setupProperty()
      userRepository.findByEmail.mockResolvedValue(null)
      userRepository.save.mockResolvedValue(makeUser() as any)

      await useCase.setupInviteContext(validInviteRequest())

      const saved = userRepository.save.mock.calls[0]![0] as any
      expect(saved.uuid).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      )
    })
  })

  // ── Company-User Link ─────────────────────────────────────────────────────

  describe('Company-User link', () => {
    const setupAll = (existingLink: any = null) => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(existingLink as any)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser() as any)
      companyUserRepository.update.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)
    }

    it('should create link when no existing company-user relation', async () => {
      setupAll(null)

      await useCase.setupInviteContext(validInviteRequest())

      expect(companyUserRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ companyId: 10, userId: 1 }),
      )
    })

    it('should update invitedAt on re-invite when link already exists', async () => {
      setupAll(makeCompanyUser())

      await useCase.setupInviteContext(validInviteRequest())

      expect(companyUserRepository.update).toHaveBeenCalledWith(
        50,
        expect.objectContaining({ invitedAt: expect.any(Date) }),
      )
      expect(companyUserRepository.save).not.toHaveBeenCalled()
    })
  })

  // ── Property & Location Creation ──────────────────────────────────────────

  describe('Property and Location creation', () => {
    const setupPre = () => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser() as any)
    }

    it('should create a location with provided data', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(locationRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          country: 'Nigeria',
          state: 'Lagos',
          area: 'Lekki',
          subarea: 'Phase 1',
          address: 'Plot 5, Lekki',
        }),
      )
    })

    it('should default country to "Nigeria" when not provided', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      const payload = validInviteRequest()
      payload.invite.properties[0].location = { country: '', state: 'Abuja', area: 'Wuse' } as any

      await useCase.setupInviteContext(payload)

      expect(locationRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ country: 'Nigeria' }),
      )
    })

    it('should create property linked to user, company, manager, and location', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(propertyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 1,
          companyId: 10,
          managerId: 20,
          locationId: 40,
          rentAmount: 500000,
          currency: 'NGN',
        }),
      )
    })

    it('should parse rentEndDate as a Date', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      await useCase.setupInviteContext(validInviteRequest())

      const saved = propertyRepository.save.mock.calls[0]![0] as any
      expect(saved.rentEndDate).toBeInstanceOf(Date)
    })

    it('should parse rentStartDate as a Date when provided', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      await useCase.setupInviteContext(validInviteRequest())

      const saved = propertyRepository.save.mock.calls[0]![0] as any
      expect(saved.rentStartDate).toBeInstanceOf(Date)
    })

    it('should default rentStartDate when not provided', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      const payload = validInviteRequest()
      payload.invite.properties[0].rent.rentStartDate = ''
      payload.invite.properties[0].rent.rentEndDate = new Date(
        Date.now() + 365 * 24 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 10)

      await useCase.setupInviteContext(payload)

      const saved = propertyRepository.save.mock.calls[0]![0] as any
      expect(saved.rentStartDate).toBeInstanceOf(Date)
    })

    it('should throw BadRequestException when rentAmount is missing or negative', async () => {
      setupPre()

      const payload = validInviteRequest()
      ;(payload.invite.properties[0].rent as any).rentAmount = undefined

      await expect(useCase.setupInviteContext(payload)).rejects.toThrow(BadRequestException)

      const negativePayload = validInviteRequest()
      ;(negativePayload.invite.properties[0].rent as any).rentAmount = -500

      await expect(useCase.setupInviteContext(negativePayload)).rejects.toThrow(BadRequestException)
    })

    it('should allow rentAmount of 0 (e.g. service-charge-only units) without sending a ₦0 overdue reminder', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty({ rentAmount: 0 }) as any)

      const payload = validInviteRequest()
      payload.invite.properties[0].rent.rentAmount = 0
      payload.invite.properties[0].rent.rentStartDate = '2024-11-01'
      payload.invite.properties[0].rent.rentEndDate = '2025-10-31'

      const result = await useCase.setupInviteContext(payload)

      expect(result.properties[0].rentAmount).toBe(0)
      expect(propertyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ rentAmount: 0 }),
      )
      expect(notificationService.notifyUser).not.toHaveBeenCalled()
    })

    it('should throw BadRequestException when rentEndDate is missing', async () => {
      setupPre()

      const payload = validInviteRequest()
      payload.invite.properties[0].rent.rentEndDate = ''

      await expect(useCase.setupInviteContext(payload)).rejects.toThrow(BadRequestException)
    })

    it('should default currency to NGN when not provided in rent data', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      await useCase.setupInviteContext(validInviteRequest())

      const saved = propertyRepository.save.mock.calls[0]![0] as any
      expect(saved.currency).toBe('NGN')
    })

    it('should create a manual account when allowDirectBankTransfer is enabled', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      const payload = validInviteRequest()
      payload.invite.properties[0].paymentAccount = {
        bank_name: 'GTBank',
        bank_code: '058',
        account_name: 'Acme Properties Ltd',
        account_number: '0123456789',
      }
      payload.invite.properties[0].allowDirectBankTransfer = true

      await useCase.setupInviteContext(payload)

      expect(addManualAccountUseCase.execute).toHaveBeenCalledWith({
        userPropertyId: 30,
        accountNumber: '0123456789',
        accountName: 'Acme Properties Ltd',
        bankName: 'GTBank',
        bankCode: '058',
      })
    })

    it('should not create a manual account when allowDirectBankTransfer is disabled', async () => {
      setupPre()
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      const payload = validInviteRequest()
      payload.invite.properties[0].paymentAccount = {
        bank_name: 'GTBank',
        bank_code: '058',
        account_name: 'Acme Properties Ltd',
        account_number: '0123456789',
      }

      await useCase.setupInviteContext(payload)

      expect(addManualAccountUseCase.execute).not.toHaveBeenCalled()
    })
  })

  // ── Return Value ───────────────────────────────────────────────────────────

  describe('setupInviteContext return value', () => {
    it('should return entities: user, company and properties', async () => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.save.mockResolvedValue(makeLocation() as any)
      propertyRepository.save.mockResolvedValue(makeProperty() as any)

      const context = await useCase.setupInviteContext(validInviteRequest())

      expect(context).toHaveProperty('user')
      expect(context).toHaveProperty('company')
      expect(context).toHaveProperty('properties')
      expect(Array.isArray(context.properties)).toBe(true)
    })
  })

  // ── Flexible Lease Duration & Dates ────────────────────────────────────────

  describe('Flexible Lease Duration & leasePeriod', () => {
    it('should successfully process a 3-week lease and infer Weekly rentType', async () => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation() as any)
      propertyRepository.findByUserId.mockResolvedValue([])
      propertyRepository.save.mockImplementation(async (data: any) => ({ ...data, id: 99 }))

      const payload = validInviteRequest()
      payload.invite.properties[0].rent = {
        rentAmount: 150000,
        rentStartDate: '2026-03-01',
        rentEndDate: '2026-03-22', // 21 days (3 weeks)
      }

      const result = await useCase.setupInviteContext(payload)

      expect(propertyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          rentType: 'Weekly',
          leaseYears: 1,
        })
      )
      expect(result.properties[0].id).toBe(99)
    })

    it('should successfully process a 4-month lease and infer Quarterly/Multi-month rentType', async () => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation() as any)
      propertyRepository.findByUserId.mockResolvedValue([])
      propertyRepository.save.mockImplementation(async (data: any) => ({ ...data, id: 100 }))

      const payload = validInviteRequest()
      payload.invite.properties[0].rent = {
        rentAmount: 800000,
        rentStartDate: '2026-03-01',
        rentEndDate: '2026-06-30', // ~4 months (121 days)
      }

      await useCase.setupInviteContext(payload)

      expect(propertyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          rentType: 'Quarterly',
          leaseYears: 1,
        })
      )
    })

    it('should auto-derive rentEndDate when leasePeriod="3 weeks" is provided without rentEndDate', async () => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation() as any)
      propertyRepository.findByUserId.mockResolvedValue([])
      propertyRepository.save.mockImplementation(async (data: any) => ({ ...data, id: 101 }))

      const payload = validInviteRequest()
      payload.invite.properties[0].rent = {
        rentAmount: 150000,
        rentStartDate: '2026-03-01',
        leasePeriod: '3 weeks',
        // rentEndDate omitted!
      }

      await useCase.setupInviteContext(payload)

      expect(propertyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          rentEndDate: new Date('2026-03-21T00:00:00.000Z'),
          rentType: 'Weekly',
        })
      )
    })

    it('should auto-derive rentEndDate when leasePeriod="4 months" is provided without rentEndDate', async () => {
      companyRepository.findByName.mockResolvedValue(makeCompany() as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation() as any)
      propertyRepository.findByUserId.mockResolvedValue([])
      propertyRepository.save.mockImplementation(async (data: any) => ({ ...data, id: 102 }))

      const payload = validInviteRequest()
      payload.invite.properties[0].rent = {
        rentAmount: 800000,
        rentStartDate: '2026-03-01',
        leasePeriod: '4 months',
      }

      await useCase.setupInviteContext(payload)

      expect(propertyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          rentEndDate: new Date('2026-06-30T00:00:00.000Z'),
          rentType: 'Quarterly',
        })
      )
    })
  })

  // ── External Platform Unit Reassignment & PR Reconciliation ────────────────

  describe('External platform unit reassignment & active PR reconciliation', () => {
    const setupPrismaMocks = (activePRs: any[] = [], dvas: any[] = []) => {
      ;(prisma as any).upward_payment_request = {
        findMany: jest.fn().mockResolvedValue(activePRs),
        update: jest.fn().mockResolvedValue({}),
      }
      ;(prisma as any).upward_dedicated_virtual_account = {
        findMany: jest.fn().mockResolvedValue(dvas),
        update: jest.fn().mockResolvedValue({}),
      }
    }

    it('should update existing property in place when Company B invites same tenant with same (platformId, externalUnitId) and re-route unpaid PENDING PR', async () => {
      const companyB = makeCompany({ id: 20, uuid: 'company-b-uuid', name: 'Beta Realty' })
      const managerB = makeManager({ id: 25, uuid: 'manager-b-uuid', companyId: 20, firstName: 'Bob', lastName: 'Builder', email: 'bob@beta.com' })
      const existingPropA = makeProperty({
        id: 30,
        uuid: 'property-uuid-001',
        userId: 1,
        companyId: 10,
        managerId: 20,
        locationId: 40,
        platformId: 7,
        externalUnitId: 'unit-101',
        externalPropertyId: 'prop-A',
        subaccountId: 111,
        manualAccountId: 222,
      })

      setupPrismaMocks(
        [
          {
            id: 500,
            uuid: 'pr-pending-001',
            status: 'PENDING',
            amountPaid: 0,
            description: 'Annual Rent',
            subaccountId: 111,
            manualAccountId: 222,
            settlementAccountId: 333,
            transactions: [],
          },
        ],
        [
          {
            id: 800,
            metadata: { lastPaymentIntent: { amount: 500000, lineItems: [{ id: 1 }] } },
          },
        ],
      )

      companyRepository.findByName.mockResolvedValue(companyB as any)
      companyRepository.update.mockResolvedValue({ ...companyB, address: '456 Ikoyi' } as any)
      managerRepository.findByEmail.mockResolvedValue(managerB as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser({ companyId: 20 }) as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation({ id: 41 }) as any)
      propertyRepository.findByUserId.mockResolvedValue([existingPropA] as any)
      propertyRepository.findByPlatformUnit.mockResolvedValue(existingPropA as any)
      paymentGateway.findOrCreateSubaccount.mockResolvedValue({ id: 999 } as any)
      propertyRepository.update.mockImplementation(async (_id: number, data: any) => ({
        ...existingPropA,
        ...data,
      }))

      const payload = validInviteRequest()
      payload.company = { name: 'Beta Realty', address: '456 Ikoyi' }
      payload.invite.properties[0].externalUnitId = 'unit-101'
      payload.invite.properties[0].externalPropertyId = 'prop-B'
      payload.invite.properties[0].manager = {
        firstName: 'Bob',
        lastName: 'Builder',
        email: 'bob@beta.com',
      }
      payload.invite.properties[0].paymentAccount = {
        bank_name: 'Access Bank',
        bank_code: '044',
        account_name: 'Beta Realty Ltd',
        account_number: '0987654321',
      }
      payload.invite.properties[0].allowDirectBankTransfer = false

      const result = await useCase.setupInviteContext(payload, 7)

      // Must NOT create a duplicate property
      expect(propertyRepository.save).not.toHaveBeenCalled()

      // Must update Property A in place with Company B's details and clear stale manualAccountId
      expect(propertyRepository.update).toHaveBeenCalledWith(
        30,
        expect.objectContaining({
          companyId: 20,
          locationId: 41,
          managerId: 25,
          platformId: 7,
          externalUnitId: 'unit-101',
          externalPropertyId: 'prop-B',
          subaccountId: 999,
          manualAccountId: null,
          isPastTenancy: false,
        }),
      )

      // Must update unpaid PENDING PR routing in place to Company B
      expect((prisma as any).upward_payment_request.update).toHaveBeenCalledWith({
        where: { id: 500 },
        data: expect.objectContaining({
          subaccountId: 999,
          manualAccountId: null,
          settlementAccountId: null,
        }),
      })

      // Must clear stale DVA payment intent
      expect((prisma as any).upward_dedicated_virtual_account.update).toHaveBeenCalledWith({
        where: { id: 800 },
        data: {
          metadata: { lastPaymentIntent: null },
        },
      })

      expect(result.properties[0].skipSubaccountSync).toBe(true)
    })

    it('should cancel and supersede PARTIAL PR (or PR with unsettled transactions) without mutating its settlement accounts', async () => {
      const companyB = makeCompany({ id: 20, uuid: 'company-b-uuid', name: 'Beta Realty' })
      const existingPropA = makeProperty({
        id: 30,
        userId: 1,
        companyId: 10,
        platformId: 7,
        externalUnitId: 'unit-101',
        subaccountId: 111,
        manualAccountId: 222,
      })

      setupPrismaMocks([
        {
          id: 501,
          uuid: 'pr-partial-001',
          status: 'PARTIAL',
          amountPaid: 200000,
          description: 'Annual Rent',
          subaccountId: 111,
          manualAccountId: 222,
          transactions: [],
        },
        {
          id: 502,
          uuid: 'pr-unsettled-002',
          status: 'PENDING',
          amountPaid: 0,
          description: 'Service Charge',
          subaccountId: 111,
          manualAccountId: 222,
          transactions: [{ id: 901, settlementStatus: 'VERIFIED' }],
        },
      ])

      companyRepository.findByName.mockResolvedValue(companyB as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager({ id: 25, companyId: 20 }) as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser({ companyId: 20 }) as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation() as any)
      propertyRepository.findByUserId.mockResolvedValue([existingPropA] as any)
      propertyRepository.findByPlatformUnit.mockResolvedValue(existingPropA as any)
      paymentGateway.findOrCreateSubaccount.mockResolvedValue({ id: 999 } as any)
      propertyRepository.update.mockImplementation(async (_id: number, data: any) => ({
        ...existingPropA,
        ...data,
      }))

      const payload = validInviteRequest()
      payload.company = { name: 'Beta Realty' }
      payload.invite.properties[0].externalUnitId = 'unit-101'
      payload.invite.properties[0].paymentAccount = {
        bank_name: 'Access Bank',
        bank_code: '044',
        account_name: 'Beta Realty Ltd',
        account_number: '0987654321',
      }

      await useCase.setupInviteContext(payload, 7)

      // Both PRs must be CANCELLED & superseded WITHOUT touching subaccountId / manualAccountId
      expect((prisma as any).upward_payment_request.update).toHaveBeenCalledWith({
        where: { id: 501 },
        data: {
          status: 'CANCELLED',
          description: 'Annual Rent [Superseded by External Reassignment]',
        },
      })
      expect((prisma as any).upward_payment_request.update).toHaveBeenCalledWith({
        where: { id: 502 },
        data: {
          status: 'CANCELLED',
          description: 'Service Charge [Superseded by External Reassignment]',
        },
      })
    })

    it('should clear stale Company A subaccountId and manualAccountId when Company B invites without bank details', async () => {
      const companyB = makeCompany({ id: 20, uuid: 'company-b-uuid', name: 'Beta Realty' })
      const existingPropA = makeProperty({
        id: 30,
        userId: 1,
        companyId: 10,
        managerId: 20,
        platformId: 7,
        externalUnitId: 'unit-101',
        subaccountId: 111,
        manualAccountId: 222,
      })

      setupPrismaMocks([
        {
          id: 503,
          uuid: 'pr-pending-003',
          status: 'PENDING',
          amountPaid: 0,
          transactions: [],
        },
      ])

      companyRepository.findByName.mockResolvedValue(companyB as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser({ companyId: 20 }) as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation() as any)
      propertyRepository.findByUserId.mockResolvedValue([existingPropA] as any)
      propertyRepository.findByPlatformUnit.mockResolvedValue(existingPropA as any)
      propertyRepository.update.mockImplementation(async (_id: number, data: any) => ({
        ...existingPropA,
        ...data,
      }))

      const payload = validInviteRequest()
      payload.company = { name: 'Beta Realty' }
      payload.invite.properties[0].externalUnitId = 'unit-101'
      delete payload.invite.properties[0].manager

      await useCase.setupInviteContext(payload, 7)

      expect(propertyRepository.update).toHaveBeenCalledWith(
        30,
        expect.objectContaining({
          companyId: 20,
          managerId: null,
          subaccountId: null,
          manualAccountId: null,
        }),
      )
      expect((prisma as any).upward_payment_request.update).toHaveBeenCalledWith({
        where: { id: 503 },
        data: expect.objectContaining({
          subaccountId: null,
          manualAccountId: null,
          settlementAccountId: null,
        }),
      })
    })

    it('should NOT overwrite another tenant property when (platformId, externalUnitId) belongs to a different user', async () => {
      const companyB = makeCompany({ id: 20, uuid: 'company-b-uuid', name: 'Beta Realty' })
      const tenant2 = makeUser({ id: 2, uuid: 'user-uuid-002', email: 'jane@example.com' })
      const tenant1Prop = makeProperty({
        id: 30,
        userId: 1, // Different tenant!
        companyId: 10,
        platformId: 7,
        externalUnitId: 'unit-101',
        externalPropertyId: 'prop-A',
      })

      setupPrismaMocks([])

      companyRepository.findByName.mockResolvedValue(companyB as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager({ id: 25, companyId: 20 }) as any)
      userRepository.findByEmail.mockResolvedValue(tenant2 as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser({ companyId: 20, userId: 2 }) as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation() as any)
      propertyRepository.findByUserId.mockResolvedValue([])
      propertyRepository.findByPlatformUnit.mockResolvedValue(tenant1Prop as any)
      propertyRepository.update.mockResolvedValue({ ...tenant1Prop, platformId: null, externalUnitId: null } as any)
      propertyRepository.save.mockResolvedValue(makeProperty({ id: 31, userId: 2, companyId: 20 }) as any)

      const payload = validInviteRequest()
      payload.company = { name: 'Beta Realty' }
      payload.invite.user.email = 'jane@example.com'
      payload.invite.properties[0].externalUnitId = 'unit-101'
      payload.invite.properties[0].externalPropertyId = 'prop-A'

      await useCase.setupInviteContext(payload, 7)

      // Detaches external IDs from Tenant 1's property
      expect(propertyRepository.update).toHaveBeenCalledWith(30, {
        platformId: null,
        externalUnitId: null,
        externalPropertyId: null,
      })
      // Creates a brand-new property for Tenant 2
      expect(propertyRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 2,
          companyId: 20,
          platformId: 7,
          externalUnitId: 'unit-101',
        }),
      )
      // Never touches PR reconciliation
      expect((prisma as any).upward_payment_request.findMany).not.toHaveBeenCalled()
    })

    it('should NOT overwrite a PM-managed property in place even if (platformId, externalUnitId) matches', async () => {
      const companyB = makeCompany({ id: 20, uuid: 'company-b-uuid', name: 'Beta Realty' })
      const pmManagedProp = makeProperty({
        id: 30,
        userId: 1,
        companyId: 10,
        pmId: 5,
        pmUnitId: 55,
        platformId: 7,
        externalUnitId: 'unit-101',
      })

      setupPrismaMocks([])

      companyRepository.findByName.mockResolvedValue(companyB as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager({ id: 25, companyId: 20 }) as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(null)
      companyUserRepository.save.mockResolvedValue(makeCompanyUser({ companyId: 20 }) as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation() as any)
      propertyRepository.findByUserId.mockResolvedValue([pmManagedProp] as any)
      propertyRepository.findByPlatformUnit.mockResolvedValue(pmManagedProp as any)
      propertyRepository.update.mockResolvedValue(pmManagedProp as any)
      propertyRepository.save.mockResolvedValue(makeProperty({ id: 32, companyId: 20 }) as any)

      const payload = validInviteRequest()
      payload.company = { name: 'Beta Realty' }
      payload.invite.properties[0].externalUnitId = 'unit-101'

      await useCase.setupInviteContext(payload, 7)

      expect(propertyRepository.save).toHaveBeenCalled()
      expect((prisma as any).upward_payment_request.findMany).not.toHaveBeenCalled()
    })

    it('should not affect non-external properties without platformId / externalUnitId', async () => {
      const existingNonExternalProp = makeProperty({
        id: 30,
        userId: 1,
        companyId: 10,
        locationId: 40,
        platformId: null,
        externalUnitId: null,
        subaccountId: 111,
        manualAccountId: 222,
      })

      setupPrismaMocks([])

      companyRepository.findByName.mockResolvedValue(makeCompany({ id: 10 }) as any)
      managerRepository.findByEmail.mockResolvedValue(makeManager() as any)
      userRepository.findByEmail.mockResolvedValue(makeUser() as any)
      companyUserRepository.findByCompanyAndUser.mockResolvedValue(makeCompanyUser() as any)
      locationRepository.findByAddress.mockResolvedValue(makeLocation({ id: 40 }) as any)
      propertyRepository.findByUserId.mockResolvedValue([existingNonExternalProp] as any)
      propertyRepository.update.mockResolvedValue(existingNonExternalProp as any)

      await useCase.setupInviteContext(validInviteRequest())

      expect(propertyRepository.findByPlatformUnit).not.toHaveBeenCalled()
      expect(propertyRepository.update).toHaveBeenCalledWith(
        30,
        expect.objectContaining({
          subaccountId: 111,
        }),
      )
      expect((prisma as any).upward_payment_request.findMany).not.toHaveBeenCalled()
    })
  })
})
