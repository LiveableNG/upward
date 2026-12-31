import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service'
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { CalculateRentScoreUseCase } from '../user/calculate-rent-score.use-case'

@Injectable()
export class GetAdminUserDetailUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    private readonly calculateRentScore: CalculateRentScoreUseCase,
  ) {}

  private decryptUser(u: any) {
    let email = ''
    let firstName = ''
    let lastName = ''
    let phone = ''

    try {
      email = this.encryption.decrypt(u.email)
      firstName = this.encryption.decrypt(u.firstName)
      lastName = this.encryption.decrypt(u.lastName)
      phone = u.phone ? this.encryption.decrypt(u.phone) : ''
    } catch (err) {
      email = u.email
      firstName = u.firstName
      lastName = u.lastName
      phone = u.phone || ''
    }

    return {
      ...u,
      email,
      firstName,
      lastName,
      phone,
    }
  }

  async execute(uuid: string) {
    // 1. Try finding upward_user first
    const u: any = await (this.prisma.upward_user as any).findUnique({
      where: { uuid },
      include: {
        properties: {
          include: {
            company: true,
            pm: true,
            location: true,
            pmUnit: {
              include: {
                property: true,
              },
            },
            tenancyPeriods: {
              orderBy: { startDate: 'asc' },
              include: {
                platformPayments: {
                  orderBy: { paymentDate: 'desc' },
                },
              },
            },
          },
        },
        transactions: {
          orderBy: { createdAt: 'desc' },
        },
        supportTickets: {
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    if (u) {
      const decryptedUser = this.decryptUser(u)

        // Calculate Upward Rent Score
      let rentScore = 500
      let scoreBand = 'Fair'
      let scoreMetrics: any = null
      let scoreCycles: any[] = []
      try {
        const scoreRes: any = await this.calculateRentScore.execute(u.uuid)
        if (scoreRes && scoreRes.success && scoreRes.data) {
          rentScore = scoreRes.data.score || 500
          scoreBand = scoreRes.data.band || 'Fair'
          scoreMetrics = scoreRes.data.metrics || null
          scoreCycles = scoreRes.data.cycles || []
        }
      } catch (err) {
        rentScore = 500
      }

      let bandColor = '#4f46e5'
      if (rentScore >= 750) {
        bandColor = '#16a34a'
      } else if (rentScore >= 650) {
        bandColor = '#0284c7'
      } else if (rentScore >= 550) {
        bandColor = '#4f46e5'
      } else {
        bandColor = '#dc2626'
      }

      const upwardScore = {
        score: rentScore,
        maxScore: 900,
        band: scoreBand,
        color: bandColor,
        metrics: scoreMetrics,
        cycles: scoreCycles,
      }

      // Fetch user credibility / rent history requests
      const rawCredibilityReqs = await this.prisma.upward_credibility_request.findMany({
        where: { userId: u.id },
        orderBy: { createdAt: 'desc' },
      })

      const credibilityRequests = await Promise.all(
        rawCredibilityReqs.map(async (req) => {
          const prop = u.properties.find((p: any) => p.uuid === req.propertyUuid)
          const propAddress =
            (prop as any)?.pmUnit?.property?.address ||
            (prop as any)?.location?.address ||
            (prop as any)?.location?.area ||
            'Property'

          const pastCycles = await this.prisma.upward_rent_cycle.findMany({
            where: {
              userId: u.id,
              userPropertyId: prop?.id,
            },
            orderBy: { dueDate: 'asc' },
          })

          let yearsOfHistory = 0
          const firstCycle = pastCycles[0]
          const lastCycle = pastCycles[pastCycles.length - 1]
          if (firstCycle && lastCycle) {
            const firstDate = new Date(firstCycle.dueDate).getTime()
            const lastDate = new Date(lastCycle.dueDate).getTime()
            const diffMs = Math.max(0, lastDate - firstDate)
            yearsOfHistory = parseFloat((diffMs / (1000 * 60 * 60 * 24 * 365.25)).toFixed(1))
          }

          let companyName = null
          let managerName = null
          let pmEmail = null
          let pmPhone = null

          try {
            companyName = req.companyName ? this.encryption.decrypt(req.companyName) : null
            managerName = req.managerName ? this.encryption.decrypt(req.managerName) : null
            pmEmail = req.email ? this.encryption.decrypt(req.email) : null
            pmPhone = req.phone ? this.encryption.decrypt(req.phone) : null
          } catch (e) {
            companyName = req.companyName
            managerName = req.managerName
            pmEmail = req.email
            pmPhone = req.phone
          }

          return {
            id: req.id,
            uuid: req.uuid,
            propertyUuid: req.propertyUuid,
            propertyAddress: propAddress,
            pmDetails: {
              companyName,
              managerName,
              email: pmEmail,
              phone: pmPhone,
            },
            status: req.status,
            sentToPmAt: req.createdAt,
            fulfilledAt: req.status === 'COMPLETED' ? req.updatedAt : null,
            yearsOfHistory,
            submittedRecordsCount: pastCycles.length,
            submittedRecords: pastCycles.map((c) => ({
              id: c.id,
              uuid: c.uuid,
              amountOwed: c.amountOwed,
              amountPaid: c.amountPaid,
              dueDate: c.dueDate,
              paidAt: c.paidAt,
              status: c.status,
              source: c.source,
            })),
          }
        })
      )

      // Fetch user's activity logs
      const activityLogs = await this.prisma.upward_app_activity_log.findMany({
        where: {
          OR: [
            { userId: u.id },
            { userEmail: decryptedUser.email },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      })

      // Fetch user property locations
      const propertyIds = decryptedUser.properties.map((p: any) => p.locationId).filter(Boolean)
      const locations = propertyIds.length > 0
        ? await this.prisma.upward_location.findMany({ where: { id: { in: propertyIds } } })
        : []

      // Fetch latest outgoing tenant.created webhook logs for this user's properties
      const propUuids: string[] = decryptedUser.properties
        .map((p: any) => p.uuid)
        .filter(Boolean)
      const webhookLogs =
        propUuids.length > 0 && this.prisma.upward_webhook_log?.findMany
          ? await this.prisma.upward_webhook_log.findMany({
              where: {
                event: 'tenant.created',
                direction: 'OUTGOING',
                OR: [
                  ...propUuids.map((pUuid) => ({
                    idempotencyKey: { startsWith: `tenant.created:${pUuid}:` },
                  })),
                  {
                    payload: {
                      path: ['data', 'upward_user_id'],
                      equals: u.uuid,
                    },
                  },
                ],
              },
              orderBy: { createdAt: 'desc' },
              take: 50,
              select: {
                id: true,
                idempotencyKey: true,
                status: true,
                responseCode: true,
                errorMessage: true,
                lastTriedAt: true,
                createdAt: true,
                payload: true,
              },
            })
          : []

      const findLatestWebhookForProperty = (pUuid: string) => {
        const match = webhookLogs.find((log: any) => {
          if (
            typeof log.idempotencyKey === 'string' &&
            log.idempotencyKey.startsWith(`tenant.created:${pUuid}:`)
          ) {
            return true
          }
          const payloadUserId = log.payload?.data?.upward_user_id
          return payloadUserId === u.uuid && decryptedUser.properties.length === 1
        })
        if (!match) return null
        return {
          id: match.id,
          status: match.status,
          responseCode: match.responseCode ?? null,
          errorMessage: match.errorMessage ?? null,
          lastTriedAt: match.lastTriedAt ?? null,
          createdAt: match.createdAt,
        }
      }

      const resolvedProperties = decryptedUser.properties.map((p: any) => {
        const loc = locations.find((l: any) => l.id === p.locationId) || p.location
        const company = p.company
          ? {
              ...p.company,
              name: p.company.name ? this.encryption.decrypt(p.company.name) : '',
              email: p.company.email ? this.encryption.decrypt(p.company.email) : null,
              phone: p.company.phone ? this.encryption.decrypt(p.company.phone) : null,
            }
          : null
        const pm = p.pm
          ? {
              id: p.pm.id,
              uuid: p.pm.uuid,
              businessName: p.pm.businessName ? this.encryption.decrypt(p.pm.businessName) : '',
              email: p.pm.email ? this.encryption.decrypt(p.pm.email) : '',
            }
          : null

        // Calculate Tenancy Lifespan from Tenancy Periods or Property Rent Dates
        const periods = p.tenancyPeriods || []
        let initialStartDate: Date | null = p.rentStartDate ? new Date(p.rentStartDate) : null
        let latestEndDate: Date | null = p.rentEndDate ? new Date(p.rentEndDate) : null

        if (periods.length > 0) {
          initialStartDate = new Date(periods[0].startDate)
          latestEndDate = new Date(periods[periods.length - 1].endDate)
        }

        let tenancyDurationMonths = 0
        let tenancyDurationYears = 0
        if (initialStartDate && latestEndDate) {
          const diffMs = Math.max(0, latestEndDate.getTime() - initialStartDate.getTime())
          const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
          tenancyDurationMonths = Math.round(diffDays / 30.4375)
          tenancyDurationYears = parseFloat((diffDays / 365.25).toFixed(1))
        }

        return {
          id: p.id,
          uuid: p.uuid,
          name: p.name,
          address: p.address,
          location: loc,
          city: loc?.area || p.city,
          state: loc?.state || p.state,
          rentAmount: p.rentAmount,
          amountPaid: p.amountPaid ?? 0,
          amountRemaining: p.amountRemaining ?? 0,
          rentStartDate: p.rentStartDate,
          rentEndDate: p.rentEndDate,
          isFirstRent: p.isFirstRent,
          isPastTenancy: p.isPastTenancy,
          rentType: p.rentType,
          leaseYears: p.leaseYears,
          currency: (p as any).currency || 'NGN',
          externalPropertyId: p.externalPropertyId,
          externalUnitId: p.externalUnitId,
          blockName: p.blockName ?? null,
          unitName: p.unitName ?? null,
          residentType: p.residentType ?? 'TENANT',
          verificationStatus: p.verificationStatus ?? null,
          gtSyncStatus: p.gtSyncStatus ?? null,
          isVerified: Boolean(p.isVerified),
          rejectionReason: p.rejectionReason ?? null,
          connectionEntryMethod: p.connectionEntryMethod ?? null,
          companyPropertyId: p.companyPropertyId ?? null,
          platformId: p.platformId ?? null,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          latestWebhook: findLatestWebhookForProperty(p.uuid),
          tenancyDurationMonths,
          tenancyDurationYears,
          initialStartDate,
          latestEndDate,
          tenancyPeriods: periods.map((tp: any) => ({
            id: tp.id,
            uuid: tp.uuid,
            startDate: tp.startDate,
            endDate: tp.endDate,
            rentAmount: tp.rentAmount,
            currency: tp.currency,
            sequenceNumber: tp.sequenceNumber,
            isInitial: tp.isInitial,
            status: tp.status,
            createdAt: tp.createdAt,
            payments: (tp.platformPayments || []).map((pay: any) => ({
              id: pay.id,
              uuid: pay.uuid,
              amount: pay.amount,
              rentAmountAtPayment: pay.rentAmountAtPayment,
              paymentDate: pay.paymentDate,
              status: pay.status,
              notes: pay.notes,
            })),
          })),
          company,
          pm,
          pmUnit: p.pmUnit,
        }
      })

      return {
        type: 'TENANT',
        id: u.id,
        uuid: u.uuid,
        email: decryptedUser.email,
        firstName: decryptedUser.firstName,
        lastName: decryptedUser.lastName,
        phone: decryptedUser.phone,
        upwardScore,
        credibilityRequests,
        savingsWalletEnabled: u.savingsWalletEnabled,
        hearAboutUs: u.hearAboutUs || null,
        isFromInvite: u.isFromInvite,
        isFromWaitlist: u.isFromWaitlist,
        invitedAt: u.isFromInvite ? ((u as any).invitedAt || u.createdAt) : null,
        joinedAt: (u as any).joinedAt || (u.isFromInvite ? null : u.createdAt),
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        properties: resolvedProperties,
        transactions: decryptedUser.transactions,
        supportTickets: decryptedUser.supportTickets,
        activityLogs,
        adminNotes: await (this.prisma as any).upward_admin_tenant_note.findMany({
          where: { userId: u.id },
          orderBy: { createdAt: 'desc' },
        }),
      }
    }

    // 2. If not found, try finding upward_pm_tenant (invited pending)
    const t = await this.prisma.upward_pm_tenant.findUnique({
      where: { uuid },
      include: {
        pm: true,
        units: {
          include: {
            property: true,
          },
        },
      },
    })

    if (!t) {
      throw new NotFoundException('User or Tenant details not found')
    }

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

    // Fetch activity logs using email
    const activityLogs = email
      ? await this.prisma.upward_app_activity_log.findMany({
          where: { userEmail: email },
          orderBy: { createdAt: 'desc' },
          take: 50,
        })
      : []

    return {
      type: 'PENDING_TENANT',
      id: `pm_t_${t.id}`,
      uuid: t.uuid,
      email,
      firstName,
      lastName,
      phone,
      isFromInvite: true,
      isFromWaitlist: false,
      invitedAt: t.inviteSentAt || t.createdAt,
      joinedAt: null,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      inviteStatus: t.inviteStatus,
      inviteSentAt: t.inviteSentAt,
      pm: t.pm
        ? {
            id: t.pm.id,
            businessName: t.pm.businessName ? this.encryption.decrypt(t.pm.businessName) : '',
            email: t.pm.email ? this.encryption.decrypt(t.pm.email) : '',
          }
        : null,
      units: t.units,
      properties: t.units.map((u: any) => u.property),
      transactions: [],
      supportTickets: [],
      activityLogs,
      adminNotes: [],
    }
  }
}
