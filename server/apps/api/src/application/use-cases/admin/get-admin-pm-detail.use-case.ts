import { Injectable, NotFoundException, Optional } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { normalizeCompanyOnboardingConfig } from '../company-connection/onboarding-config.helper'

@Injectable()
export class GetAdminPmDetailUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private resolvePayAppBaseUrl(): string {
    const rawBaseUrl =
      this.configService?.get<string>('PAY_APP_URL') ||
      this.configService?.get<string>('UPWARD_PAY_URL') ||
      this.configService?.get<string>('FRONTEND_URL') ||
      process.env.PAY_APP_URL ||
      process.env.UPWARD_PAY_URL ||
      process.env.FRONTEND_URL ||
      'https://upward.goodtenants.io'

    return rawBaseUrl.split(',')[0]!.trim().replace(/\/+$/, '')
  }

  private decryptTenant(t: any) {
    let email = ''
    let firstName = ''
    let lastName = ''
    let phone = ''

    try {
      email = t.emailEncrypted ? this.encryption.decrypt(t.emailEncrypted) : ''
      firstName = t.firstNameEncrypted ? this.encryption.decrypt(t.firstNameEncrypted) : ''
      lastName = t.lastNameEncrypted ? this.encryption.decrypt(t.lastNameEncrypted) : ''
      phone = t.phoneEncrypted ? this.encryption.decrypt(t.phoneEncrypted) : ''
    } catch (err) {
      email = t.emailEncrypted || ''
      firstName = t.firstNameSearch || ''
      lastName = t.lastNameSearch || ''
      phone = t.phoneEncrypted || ''
    }

    return {
      ...t,
      email,
      firstName,
      lastName,
      phone,
    }
  }

  private decryptOptional(value?: string | null) {
    if (!value) return ''

    try {
      return this.encryption.decrypt(value)
    } catch (err) {
      return value
    }
  }

  async execute(uuid: string) {
    const pm = await this.prisma.upward_property_manager.findUnique({
      where: { uuid },
      include: {
        properties: {
          include: {
            units: {
              include: {
                tenant: true,
                userProperties: {
                  include: {
                    user: true,
                  },
                },
              },
            },
          },
        },
        tenants: true,
        verification: true,
        subscription: true,
        wallet: true,
        dedicatedVirtualAccount: true,
        walletTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        subscriptionInvoices: {
          orderBy: { deductionDate: 'desc' },
          take: 50,
        },
      },
    })

    const subscriptionLogs = pm
      ? await this.prisma.upward_subscription_log.findMany({
          where: { pmId: pm.id },
          include: {
            admin: {
              select: {
                email: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        })
      : []

    if (!pm) {
      // Try finding platform company in upward_company
      const company = await this.prisma.upward_company.findUnique({
        where: { uuid },
        include: {
          platform: { select: { id: true, name: true } },
          connectCodes: { orderBy: { createdAt: 'desc' } },
          companyProperties: { where: { isActive: true }, orderBy: { label: 'asc' } },
          properties: {
            include: {
              user: true,
              location: true,
              companyProperty: true,
            },
          },
          managers: true,
        },
      })

      if (!company) {
        throw new NotFoundException('Property Manager or Platform Company not found')
      }

      const decryptedName = this.encryption.decrypt(company.name).trim()
      const decryptedEmail = company.email ? this.encryption.decrypt(company.email).trim() : ''
      const decryptedPhone = company.phone ? this.encryption.decrypt(company.phone).trim() : 'N/A'

      const firstManager = company.managers && company.managers[0]
      let resolvedFirstName = ''
      let resolvedLastName = ''
      
      if (firstManager) {
        resolvedFirstName = firstManager.firstName ? this.encryption.decrypt(firstManager.firstName).trim() : ''
        resolvedLastName = firstManager.lastName ? this.encryption.decrypt(firstManager.lastName).trim() : ''
      }

      // Map tenancy properties to standard property/units layout
      const mappedProperties = company.properties.map((p) => {
        let tenantInfo: any = null
        if (p.user) {
          let email = ''
          let firstName = ''
          let lastName = ''
          let phone = ''

          try {
            email = this.encryption.decrypt(p.user.email)
            firstName = this.encryption.decrypt(p.user.firstName)
            lastName = this.encryption.decrypt(p.user.lastName)
            phone = p.user.phone ? this.encryption.decrypt(p.user.phone) : ''
          } catch (err) {
            email = p.user.email
            firstName = p.user.firstName
            lastName = p.user.lastName
            phone = p.user.phone || ''
          }

          tenantInfo = {
            uuid: p.user.uuid,
            firstName,
            lastName,
            email,
            phone,
          }
        }

        return {
          id: p.id,
          address:
            [p.companyProperty?.label || p.blockName, p.location?.address || p.companyProperty?.address]
              .filter(Boolean)
              .join(' · ') || 'Property Tenancy',
          currency: p.currency,
          subaccountId: p.subaccountId ? p.subaccountId.toString() : 'None linked',
          units: [
            {
              id: p.id,
              unitName: p.unitName || 'Main Unit',
              rentAmount: p.rentAmount,
              rentStartDate: p.rentStartDate,
              rentDueDate: p.rentEndDate,
              currency: p.currency,
              status: p.user ? 'OCCUPIED' : 'VACANT',
              tenant: tenantInfo,
            }
          ]
        }
      })

      // Get tenants list
      const companyTenants = company.properties.map((p) => {
        if (!p.user) return null
        let email = ''
        let firstName = ''
        let lastName = ''
        let phone = ''

        try {
          email = this.encryption.decrypt(p.user.email)
          firstName = this.encryption.decrypt(p.user.firstName)
          lastName = this.encryption.decrypt(p.user.lastName)
          phone = p.user.phone ? this.encryption.decrypt(p.user.phone) : ''
        } catch (err) {
          email = p.user.email
          firstName = p.user.firstName
          lastName = p.user.lastName
          phone = p.user.phone || ''
        }

        return {
          id: p.user.id,
          uuid: p.user.uuid,
          email,
          firstName,
          lastName,
          phone,
          inviteStatus: 'ACCEPTED',
        }
      }).filter(Boolean)

      const payAppBaseUrl = this.resolvePayAppBaseUrl()
      const activeConnectCode = company.connectCodes.find((c) => c.isActive) ?? null

      return {
        type: 'PM',
        id: `co_${company.id}`,
        uuid: company.uuid,
        email: decryptedEmail,
        firstName: resolvedFirstName,
        lastName: resolvedLastName,
        businessName: decryptedName,
        phone: decryptedPhone,
        isVerified: true,
        createdAt: company.createdAt,
        updatedAt: company.updatedAt,
        properties: mappedProperties,
        tenants: companyTenants,
        rentPayments: [],
        activityLogs: [],
        verification: null,
        subscription: null,
        subscriptionLogs: [],
        wallet: null,
        dedicatedVirtualAccount: null,
        walletTransactions: [],
        subscriptionInvoices: [],
        billingSummary: null,
        communityOnboarding: {
          platformName: company.platform?.name ?? null,
          externalCompanyId: company.externalCompanyId ?? null,
          whitelabelCode: company.whitelabelCode ?? null,
          collectRentEnabled: company.collectRentEnabled,
          onboardingConfig: normalizeCompanyOnboardingConfig(
            (company as any).onboardingConfig,
          ),
          activeCode: activeConnectCode?.code ?? null,
          linkToken: activeConnectCode?.linkToken ?? null,
          connectLink: activeConnectCode
            ? `${payAppBaseUrl}/connect/${activeConnectCode.linkToken}`
            : null,
          connectCodes: company.connectCodes.map((c) => ({
            uuid: c.uuid,
            code: c.code,
            linkToken: c.linkToken,
            connectLink: `${payAppBaseUrl}/connect/${c.linkToken}`,
            label: c.label ?? null,
            isActive: c.isActive,
            expiresAt: c.expiresAt ?? null,
            createdAt: c.createdAt,
          })),
          syncedProperties: company.companyProperties.map((prop) => ({
            id: prop.id,
            uuid: prop.uuid,
            externalPropertyId: prop.externalPropertyId,
            label: prop.label,
            address: prop.address ?? null,
          })),
        },
      }
    }

    // Decrypt tenants list
    const decryptedTenants = pm.tenants.map((t) => this.decryptTenant(t))

    // Decrypt tenants inside properties.units
    const decryptedProperties = pm.properties.map((prop) => {
      const decryptedUnits = prop.units.map((unit: any) => {
        let tenantInfo: any = null

        if (unit.tenant) {
          tenantInfo = this.decryptTenant(unit.tenant)
        } else if (unit.userProperties && unit.userProperties.length > 0) {
          const activeUpwardUser = unit.userProperties[0]?.user
          if (activeUpwardUser) {
            let email = ''
            let firstName = ''
            let lastName = ''
            let phone = ''

            try {
              email = this.encryption.decrypt(activeUpwardUser.email)
              firstName = this.encryption.decrypt(activeUpwardUser.firstName)
              lastName = this.encryption.decrypt(activeUpwardUser.lastName)
              phone = activeUpwardUser.phone ? this.encryption.decrypt(activeUpwardUser.phone) : ''
            } catch (err) {
              email = activeUpwardUser.email
              firstName = activeUpwardUser.firstName
              lastName = activeUpwardUser.lastName
              phone = activeUpwardUser.phone || ''
            }

            tenantInfo = {
              uuid: activeUpwardUser.uuid,
              firstName,
              lastName,
              email,
              phone,
            }
          }
        }

        return {
          ...unit,
          tenant: tenantInfo
        }
      })
      return {
        ...prop,
        units: decryptedUnits
      }
    })

    // Fetch activity logs
    const activityLogs = await this.prisma.upward_app_activity_log.findMany({
      where: {
        OR: [
          { pmId: pm.id },
          { userEmail: pm.email },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    // Fetch rent payments recorded
    const rentPayments = await this.prisma.upward_pm_rent_payment.findMany({
      where: {
        unit: {
          property: {
            pmId: pm.id,
          },
        },
      },
      orderBy: { paymentDate: 'desc' },
      take: 100,
    })

    // Calculate subscription, billing runway, and next billing date
    let nextBillingDate: string | null = null
    let daysUntilNextBilling: number | null = null
    const sub = pm.subscription

    if (sub && sub.tier !== 'FREE' && sub.anniversaryDate) {
      const today = new Date()
      // Look for pending invoice with scheduled deduction date
      const pendingInvoice = pm.subscriptionInvoices?.find(
        (inv) => inv.paymentStatus === 'PENDING' && new Date(inv.deductionDate) >= today,
      )

      let targetDate: Date
      if (pendingInvoice) {
        targetDate = new Date(pendingInvoice.deductionDate)
      } else {
        const anniversaryDay = sub.anniversaryDate
        const currentYear = today.getFullYear()
        const currentMonth = today.getMonth()
        const currentDay = today.getDate()

        if (currentDay < anniversaryDay) {
          targetDate = new Date(currentYear, currentMonth, anniversaryDay)
        } else {
          targetDate = new Date(currentYear, currentMonth + 1, anniversaryDay)
        }
      }

      nextBillingDate = targetDate.toISOString()
      const diffMs = targetDate.getTime() - today.getTime()
      daysUntilNextBilling = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))
    }

    let totalUnitsCount = 0
    let occupiedUnitsCount = 0
    for (const prop of decryptedProperties || []) {
      for (const unit of prop.units || []) {
        totalUnitsCount++
        if (unit.tenant) {
          occupiedUnitsCount++
        }
      }
    }

    const billableUnits = sub?.unitBillingMode === 'ALL' ? totalUnitsCount : occupiedUnitsCount
    const yearlyRate = sub?.tier === 'TIER_2' ? 1500 : sub?.tier === 'TIER_3' ? 2250 : 0
    const monthlySpend = Math.round(billableUnits * (yearlyRate / 12))
    const yearlySpend = billableUnits * yearlyRate
    const currentBalance = pm.wallet?.balance ?? 0
    const coverageMonths =
      monthlySpend > 0 ? Number((currentBalance / monthlySpend).toFixed(1)) : sub?.tier === 'FREE' ? null : 999

    let walletStatus = 'HEALTHY'
    if (sub && sub.tier !== 'FREE') {
      if (currentBalance < monthlySpend) {
        walletStatus = 'ACTION_REQUIRED'
      } else if (currentBalance < monthlySpend * 2) {
        walletStatus = 'LOW_BALANCE'
      } else {
        walletStatus = 'HEALTHY'
      }
    }

    return {
      type: 'PM',
      id: pm.id.toString(),
      uuid: pm.uuid,
      email: this.decryptOptional(pm.email),
      firstName: this.decryptOptional(pm.firstName),
      lastName: this.decryptOptional(pm.lastName),
      businessName: this.decryptOptional(pm.businessName),
      phone: this.decryptOptional(pm.phone),
      personalEmail: this.decryptOptional(pm.personalEmail),
      personalPhone: this.decryptOptional(pm.personalPhone),
      isVerified: pm.isVerified,
      isBlocked: pm.isBlocked,
      isManuallyBlocked: (pm as any).isManuallyBlocked,
      createdAt: pm.createdAt,
      updatedAt: pm.updatedAt,
      properties: decryptedProperties,
      tenants: decryptedTenants,
      rentPayments,
      activityLogs,
      verification: pm.verification,
      subscription: pm.subscription,
      subscriptionLogs,
      wallet: pm.wallet || {
        balance: 0,
        currency: 'NGN',
        isActive: true,
      },
      dedicatedVirtualAccount: pm.dedicatedVirtualAccount
        ? {
            accountNumber: pm.dedicatedVirtualAccount.accountNumber,
            accountName: pm.dedicatedVirtualAccount.accountName,
            bankName: pm.dedicatedVirtualAccount.bankName,
            bankCode: pm.dedicatedVirtualAccount.bankCode,
          }
        : null,
      walletTransactions: pm.walletTransactions || [],
      subscriptionInvoices: pm.subscriptionInvoices || [],
      billingSummary: {
        totalUnitsCount,
        occupiedUnitsCount,
        billableUnits,
        yearlyRate,
        monthlySpend,
        yearlySpend,
        coverageMonths,
        walletStatus,
        nextBillingDate,
        daysUntilNextBilling,
      },
    }
  }
}
