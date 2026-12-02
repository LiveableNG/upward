import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import {
  AdminOperationalStatus,
  COMMERCE_ORDER_REPOSITORY,
  CommerceOrderRepository,
  CommerceVendorSuborder,
  CommerceOrderItem,
  CommerceFulfilmentEvent,
  CustomerFulfilmentStatus,
} from '../../../../domains/commerce/commerce-order.repository'
import {
  AdminCommerceSubOrderDto,
  AdminFulfilmentTransitionAction,
  AdminUpdateFulfilmentDto,
} from '../../dto/admin-commerce.dto'
import { NotificationService } from '../../../../shared/infrastructure/common/notification.service'
import { EmailService } from '../../../../shared/infrastructure/email/email.service'
import { SmsService } from '../../../../shared/infrastructure/sms/sms.service'
import { EncryptionService } from '../../../../shared/infrastructure/common/encryption.service'
import { USER_REPOSITORY, UserRepository } from '../../../../domains/users/user.repository'
import { ConfigService } from '@nestjs/config'
import { SendCommerceThankYouEmailUseCase } from '../send-commerce-thank-you-email.use-case'

@Injectable()
export class AdminUpdateSubOrderFulfilmentUseCase {
  private readonly logger = new Logger(AdminUpdateSubOrderFulfilmentUseCase.name)
  private readonly frontendUrl: string

  constructor(
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
    @Optional()
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    private readonly encryption?: EncryptionService,
    @Optional()
    @Inject(USER_REPOSITORY)
    private readonly userRepo?: UserRepository,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly thankYouEmailUseCase?: SendCommerceThankYouEmailUseCase,
    @Optional()
    private readonly smsService?: SmsService,
  ) {
    this.frontendUrl = (
      this.configService?.get<string>('FRONTEND_URL') || 'https://upward.goodtenants.io'
    )
      .split(',')[0]!
      .trim()
  }

  async execute(
    subOrderUuid: string,
    adminActorId: string,
    dto: AdminUpdateFulfilmentDto,
  ): Promise<AdminCommerceSubOrderDto> {
    const subOrder = await this.orderRepo.findSubOrderByUuid(subOrderUuid)
    if (!subOrder) {
      throw new NotFoundException(`Vendor sub-order '${subOrderUuid}' not found`)
    }

    const order = subOrder.order || (await this.orderRepo.findOrderById(subOrder.orderId))
    if (!order) {
      throw new NotFoundException(`Parent order for sub-order '${subOrderUuid}' not found`)
    }

    // Validation 1: Master order must be paid
    if (order.paymentStatus !== 'PAID') {
      throw new BadRequestException('Cannot perform fulfilment operations on an unpaid order')
    }

    // Validation 2: Master order must not be cancelled or refunded
    if (order.status === 'CANCELLED' || order.status === 'REFUNDED') {
      throw new BadRequestException(`Cannot perform fulfilment operations on order with status '${order.status}'`)
    }

    const items = subOrder.items || []
    const isServiceSubOrder = items.some((it) => it.offeringType === 'SERVICE')
    const effectiveRiderName = dto.riderName ?? dto.technicianName
    const effectiveRiderPhone = dto.riderPhone ?? dto.technicianPhone

    let targetCustomerStatus: CustomerFulfilmentStatus | undefined
    let targetOperationalStatus: AdminOperationalStatus | undefined
    const dispatchData: any = {}
    let eventTitle = dto.customTitle
    let eventDescription = dto.customDescription
    let isCustomerVisible = dto.isCustomerVisible ?? true
    let payableStatusUpdate: { status: string; eligibleAt?: Date } | undefined
    let checkAllSubOrdersCompleted = false

    const now = new Date()

    switch (dto.action) {
      case AdminFulfilmentTransitionAction.CONFIRM_BY_VENDOR:
      case AdminFulfilmentTransitionAction.VENDOR_CONFIRM: {
        targetCustomerStatus = 'PROCESSING'
        targetOperationalStatus = 'VENDOR_CONFIRMED'
        eventTitle = eventTitle || 'Vendor Confirmed'
        eventDescription = eventDescription || 'Vendor has confirmed and begun preparing the order items'
        break
      }

      // PRODUCT LIFECYCLE
      case AdminFulfilmentTransitionAction.DISPATCH:
      case AdminFulfilmentTransitionAction.DISPATCH_CARRIER: {
        if (isServiceSubOrder) {
          throw new BadRequestException('Cannot dispatch carrier for a service sub-order; use service scheduling')
        }

        targetCustomerStatus = 'DISPATCHED'
        targetOperationalStatus = 'CARRIER_DISPATCHED'
        if (dto.carrierName !== undefined) dispatchData.carrierName = dto.carrierName
        if (dto.trackingNumber !== undefined) dispatchData.trackingNumber = dto.trackingNumber
        if (dto.trackingUrl !== undefined) dispatchData.trackingUrl = dto.trackingUrl
        if (effectiveRiderName !== undefined) dispatchData.technicianName = effectiveRiderName
        if (effectiveRiderPhone !== undefined) dispatchData.technicianPhone = effectiveRiderPhone

        const riderInfo = effectiveRiderName
          ? `with rider ${effectiveRiderName}${effectiveRiderPhone ? ` (${effectiveRiderPhone})` : ''}`
          : dto.carrierName
          ? `via ${dto.carrierName}`
          : 'and is in transit to destination'

        eventTitle = eventTitle || 'Package Dispatched'
        eventDescription = eventDescription || `Package has been dispatched ${riderInfo}`
        break
      }

      case AdminFulfilmentTransitionAction.OUT_FOR_DELIVERY: {
        if (isServiceSubOrder) {
          throw new BadRequestException('Cannot set out for delivery on a service sub-order')
        }

        targetCustomerStatus = 'OUT_FOR_DELIVERY'
        if (dto.carrierName !== undefined) dispatchData.carrierName = dto.carrierName
        if (dto.trackingNumber !== undefined) dispatchData.trackingNumber = dto.trackingNumber
        if (dto.trackingUrl !== undefined) dispatchData.trackingUrl = dto.trackingUrl
        if (effectiveRiderName !== undefined) dispatchData.technicianName = effectiveRiderName
        if (effectiveRiderPhone !== undefined) dispatchData.technicianPhone = effectiveRiderPhone

        const riderInfo = effectiveRiderName
          ? `with rider ${effectiveRiderName}${effectiveRiderPhone ? ` (${effectiveRiderPhone})` : ''}`
          : 'with local delivery dispatch'

        eventTitle = eventTitle || 'Out for Delivery'
        eventDescription = eventDescription || `Package is out for delivery ${riderInfo}`
        break
      }

      case AdminFulfilmentTransitionAction.DELIVER: {
        if (isServiceSubOrder) {
          throw new BadRequestException('Cannot deliver a service sub-order; use complete service')
        }

        targetCustomerStatus = 'DELIVERED'
        targetOperationalStatus = 'DELIVERED_PENDING_INSPECTION'
        dispatchData.deliveredAt = now
        // 48 hours cooling period
        const coolingPeriodEndsAt = new Date(now.getTime() + 48 * 60 * 60 * 1000)
        dispatchData.coolingPeriodEndsAt = coolingPeriodEndsAt

        // Vendor payable moves to IN_COOLING_PERIOD
        payableStatusUpdate = { status: 'IN_COOLING_PERIOD' }

        if (effectiveRiderName !== undefined) dispatchData.technicianName = effectiveRiderName
        if (effectiveRiderPhone !== undefined) dispatchData.technicianPhone = effectiveRiderPhone

        eventTitle = eventTitle || 'Package Delivered'
        eventDescription =
          eventDescription || 'Package has been delivered to the recipient address'
        break
      }

      // SERVICE LIFECYCLE
      case AdminFulfilmentTransitionAction.SCHEDULE_SERVICE:
      case AdminFulfilmentTransitionAction.SERVICE_SCHEDULE: {
        if (!isServiceSubOrder) {
          throw new BadRequestException('Cannot schedule service appointment on a product sub-order')
        }
        if (!dto.serviceScheduledAt) {
          throw new BadRequestException('serviceScheduledAt is required to schedule service appointment')
        }

        const scheduledDate = new Date(dto.serviceScheduledAt)
        if (isNaN(scheduledDate.getTime())) {
          throw new BadRequestException('Invalid serviceScheduledAt date format')
        }

        targetCustomerStatus = 'SERVICE_SCHEDULED'
        dispatchData.serviceScheduledAt = scheduledDate
        if (dto.serviceWindowNotes) {
          dispatchData.serviceWindowNotes = dto.serviceWindowNotes
        }
        if (effectiveRiderName !== undefined) {
          dispatchData.technicianName = effectiveRiderName
        }
        if (effectiveRiderPhone !== undefined) {
          dispatchData.technicianPhone = effectiveRiderPhone
        }

        const specialistInfo = effectiveRiderName
          ? ` with specialist ${effectiveRiderName}${effectiveRiderPhone ? ` (${effectiveRiderPhone})` : ''}`
          : ''

        eventTitle = eventTitle || 'Service Scheduled'
        eventDescription =
          eventDescription ||
          `Service appointment confirmed for ${scheduledDate.toLocaleDateString('en-NG', {
            dateStyle: 'medium',
          })}${specialistInfo}`
        break
      }

      case AdminFulfilmentTransitionAction.ASSIGN_TECHNICIAN:
      case AdminFulfilmentTransitionAction.TECHNICIAN_ASSIGN: {
        if (!isServiceSubOrder) {
          throw new BadRequestException('Cannot assign technician to a product sub-order')
        }
        if (!dto.technicianName) {
          throw new BadRequestException('technicianName is required to assign technician')
        }

        targetOperationalStatus = 'TECHNICIAN_ASSIGNED'
        dispatchData.technicianName = dto.technicianName
        if (dto.technicianPhone) dispatchData.technicianPhone = dto.technicianPhone

        isCustomerVisible = dto.isCustomerVisible ?? true
        eventTitle = eventTitle || 'Technician Assigned'
        eventDescription =
          eventDescription ||
          `Technician ${dto.technicianName} assigned to service sub-order`
        break
      }

      case AdminFulfilmentTransitionAction.TECHNICIAN_EN_ROUTE: {
        if (!isServiceSubOrder) {
          throw new BadRequestException('Cannot set service team en route on a product sub-order')
        }
        if (subOrder.customerStatus === 'TECHNICIAN_EN_ROUTE') {
          return this.mapToAdminSubOrderDto(subOrder)
        }
        if (
          subOrder.customerStatus !== 'SERVICE_SCHEDULED' &&
          subOrder.customerStatus !== 'PROCESSING'
        ) {
          throw new BadRequestException(
            `Cannot transition to TECHNICIAN_EN_ROUTE from current status '${subOrder.customerStatus}'`,
          )
        }

        const resolvedCrewName = (dto.technicianName || dto.riderName || subOrder.technicianName || '').trim()
        const resolvedCrewPhone = (dto.technicianPhone || dto.riderPhone || subOrder.technicianPhone || '').trim()
        if (!resolvedCrewName || !resolvedCrewPhone) {
          throw new BadRequestException(
            'Assigned specialist / crew name and contact phone are required before marking en route',
          )
        }

        targetCustomerStatus = 'TECHNICIAN_EN_ROUTE'
        targetOperationalStatus = 'TECHNICIAN_ASSIGNED'
        dispatchData.technicianName = resolvedCrewName
        dispatchData.technicianPhone = resolvedCrewPhone
        if (dto.serviceWindowNotes !== undefined) {
          dispatchData.serviceWindowNotes = dto.serviceWindowNotes
        }
        if (dto.serviceScheduledAt) {
          const parsedDate = new Date(dto.serviceScheduledAt)
          if (!isNaN(parsedDate.getTime())) {
            dispatchData.serviceScheduledAt = parsedDate
          }
        }

        eventTitle = eventTitle || 'Service Team En Route'
        eventDescription =
          eventDescription ||
          `${resolvedCrewName} (${resolvedCrewPhone}) is on the way to handle your service request.${dto.serviceWindowNotes ? ` Note: ${dto.serviceWindowNotes}` : ''}`
        break
      }

      case AdminFulfilmentTransitionAction.COMPLETE_SERVICE: {
        if (!isServiceSubOrder) {
          throw new BadRequestException('Cannot complete service on a product sub-order; use deliver')
        }
        if (subOrder.customerStatus === 'SERVICE_COMPLETED') {
          return this.mapToAdminSubOrderDto(subOrder)
        }
        if (
          subOrder.customerStatus !== 'TECHNICIAN_EN_ROUTE' &&
          subOrder.customerStatus !== 'SERVICE_SCHEDULED' &&
          subOrder.customerStatus !== 'PROCESSING'
        ) {
          throw new BadRequestException(
            `Cannot transition to SERVICE_COMPLETED from current status '${subOrder.customerStatus}'`,
          )
        }

        targetCustomerStatus = 'SERVICE_COMPLETED'
        targetOperationalStatus = 'DELIVERED_PENDING_INSPECTION'
        dispatchData.deliveredAt = now
        const coolingPeriodEndsAt = new Date(now.getTime() + 48 * 60 * 60 * 1000)
        dispatchData.coolingPeriodEndsAt = coolingPeriodEndsAt

        // Vendor payable moves to IN_COOLING_PERIOD
        payableStatusUpdate = { status: 'IN_COOLING_PERIOD' }

        eventTitle = eventTitle || 'Service Completed'
        eventDescription =
          eventDescription || 'Service work has been completed by the technician'
        break
      }

      // ADMIN CONFIRM RECEIPT (Overriding on behalf of tenant)
      case AdminFulfilmentTransitionAction.ADMIN_CONFIRM_RECEIPT: {
        if (subOrder.customerStatus === 'RECEIVED_CONFIRMED') {
          return this.mapToAdminSubOrderDto(subOrder)
        }
        if (
          subOrder.customerStatus !== 'DELIVERED' &&
          subOrder.customerStatus !== 'SERVICE_COMPLETED'
        ) {
          throw new BadRequestException(
            `Cannot confirm receipt for sub-order in status '${subOrder.customerStatus}'. Must be DELIVERED or SERVICE_COMPLETED`,
          )
        }

        targetCustomerStatus = 'RECEIVED_CONFIRMED'
        targetOperationalStatus = 'FULFILMENT_CLOSED'
        dispatchData.tenantConfirmedAt = now

        // Vendor payable moves to ELIGIBLE_FOR_PAYOUT
        payableStatusUpdate = {
          status: 'ELIGIBLE_FOR_PAYOUT',
          eligibleAt: now,
        }
        checkAllSubOrdersCompleted = true

        eventTitle = eventTitle || 'Receipt Confirmed'
        eventDescription =
          eventDescription || 'Fulfilment verified and receipt confirmed by Upward Administrator'
        break
      }

      default:
        throw new BadRequestException(`Unsupported transition action: ${dto.action}`)
    }

    if (dto.adminOperationalNotes) {
      dispatchData.adminOperationalNotes = dto.adminOperationalNotes
    }

    const updatedSubOrder = await this.orderRepo.executeSubOrderFulfilmentTransition({
      subOrderId: subOrder.id!,
      orderId: order.id!,
      customerStatus: targetCustomerStatus,
      operationalStatus: targetOperationalStatus,
      dispatchData,
      event: {
        status: targetCustomerStatus || subOrder.customerStatus,
        title: eventTitle!,
        description: eventDescription!,
        isCustomerVisible,
        carrierName: dispatchData.carrierName || subOrder.carrierName,
        trackingNumber: dispatchData.trackingNumber || subOrder.trackingNumber,
        serviceDateTime: dispatchData.serviceScheduledAt || subOrder.serviceScheduledAt,
        actorType: 'ADMIN',
        actorId: adminActorId,
      },
      payableStatusUpdate,
      checkAllSubOrdersCompleted,
      auditLog: {
        event: `FULFILMENT_${dto.action}`,
        fromState: subOrder.customerStatus,
        toState: targetCustomerStatus || subOrder.customerStatus,
        actorType: 'ADMIN',
        actorId: adminActorId,
        details: {
          subOrderUuid,
          subOrderNumber: subOrder.subOrderNumber,
          action: dto.action,
          operationalStatus: targetOperationalStatus || subOrder.operationalStatus,
          notes: dto.adminOperationalNotes,
        },
      },
    })

    // Multi-channel notifications for customer-visible milestones
    const isMultiPackage = Boolean(order.subOrders && order.subOrders.length > 1)
    const orderLabel = isMultiPackage ? subOrder.subOrderNumber : order.orderNumber
    const isDeliveryConfirmationMilestone =
      targetCustomerStatus === 'DELIVERED' || targetCustomerStatus === 'SERVICE_COMPLETED'
    const orderDeepLinkPath = `/dashboard/lifestyle/orders?uuid=${order.uuid}`
    const formattedDeadline = dispatchData.coolingPeriodEndsAt
      ? new Date(dispatchData.coolingPeriodEndsAt).toLocaleString('en-NG', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : null

    if (this.notificationService && isCustomerVisible) {
      this.notificationService
        .notifyUser(order.userId, {
          title: isDeliveryConfirmationMilestone
            ? `${eventTitle} — Confirm Within 48 Hours`
            : `Order Update: ${eventTitle}`,
          message: isDeliveryConfirmationMilestone
            ? `Your order (${orderLabel}) has arrived. Please confirm your items within 48 hours. Your payment stays protected in Upward Escrow and will auto-accept after 48 hours if no issue is reported.`
            : `${eventDescription} (${orderLabel})`,
          type: 'PAYMENT',
          url: orderDeepLinkPath,
        })
        .catch((err) =>
          this.logger.error(`Failed to dispatch in-app notification for sub-order ${subOrderUuid}`, err),
        )
    }

    if ((this.emailService || this.smsService) && this.userRepo && this.encryption && isCustomerVisible) {
      this.userRepo
        .findById(order.userId)
        .then(async (user): Promise<void> => {
          const tenantEmail = user?.email ? this.encryption!.decrypt(user.email) : ''
          const hasValidEmail = Boolean(tenantEmail && tenantEmail.includes('@') && !tenantEmail.endsWith('@upward.com'))

          if (!hasValidEmail) {
            const rawPhone = user?.phone ? this.encryption!.decrypt(user.phone) : order.recipientPhone
            if (rawPhone && this.smsService) {
              await this.smsService.sendSms({
                to: rawPhone,
                message: isDeliveryConfirmationMilestone
                  ? `Upward (${orderLabel}): ${eventTitle}. Please confirm your items in the app within 48 hours. Unreported items auto-accept after 48h.`
                  : `Upward (${orderLabel}): ${eventTitle} — ${eventDescription}`,
              })
            }
            return
          }

          if (!this.emailService) return

          const trackingUrl = `${this.frontendUrl}${orderDeepLinkPath}`
          const subOrderItemsHtml = (subOrder.items || []).map((it) => {
            const snap = (it.snapshotData as any) || {}
            return `<li style="font-size: 13px; color: #444444; margin-bottom: 4px;">${it.quantity}x ${snap.title || snap.name || `Offering #${it.offeringId}`}</li>`
          }).join('')

          const escrowActionBlockHtml = isDeliveryConfirmationMilestone
            ? `
                <div style="background-color: #FFF8F5; border: 1px solid #F0D5C8; border-radius: 10px; padding: 16px 18px; margin-bottom: 22px;">
                  <div style="font-size: 13.5px; font-weight: 700; color: #B65B37; margin-bottom: 6px;">
                    Action Required: 48-Hour Escrow Confirmation Window
                  </div>
                  <p style="font-size: 13px; color: #3D3833; margin: 0 0 8px; line-height: 1.55;">
                    Your payment is safely held in <strong>Upward Escrow</strong>. Please inspect your delivered items and confirm receipt in the app within <strong>48 hours</strong>${formattedDeadline ? ` (by <strong>${formattedDeadline}</strong>)` : ''}.
                  </p>
                  <p style="font-size: 12.5px; color: #5C5650; margin: 0; line-height: 1.5;">
                    If any item is missing or damaged, simply uncheck it during confirmation so its funds remain held in escrow for Upward review. If no issue is reported within 48 hours, all items will be automatically accepted.
                  </p>
                </div>
              `
            : ''

          const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #1E1B18; line-height: 1.5;">
              <div style="background-color: #B65B37; height: 6px; width: 100%;"></div>
              <div style="padding: 32px 24px; background-color: #FAF8F6; border-radius: 0 0 12px 12px; border: 1px solid #E5E2DC; border-top: none;">
                <h2 style="color: #B65B37; margin: 0 0 8px; font-size: 20px;">${
                  isDeliveryConfirmationMilestone
                    ? `${eventTitle} — Confirm Your Items`
                    : `Order Status Update: ${eventTitle}`
                }</h2>
                <p style="font-size: 14px; color: #666666; margin: 0 0 20px;">Your order <strong>${orderLabel}</strong> has a new milestone update.</p>
                <div style="background-color: #FFFFFF; border: 1px solid #E5E2DC; border-radius: 8px; padding: 18px; margin-bottom: 20px;">
                  <div style="font-size: 14px; font-weight: 600; color: #1E1B18; margin-bottom: 6px;">${eventTitle}</div>
                  <div style="font-size: 13.5px; color: #555555;">${eventDescription}</div>
                  ${dispatchData.carrierName && dispatchData.trackingNumber ? `<div style="margin-top: 10px; font-size: 12.5px; color: #888888;">Carrier: ${dispatchData.carrierName} · Tracking: ${dispatchData.trackingNumber}</div>` : ''}
                  ${subOrderItemsHtml ? `
                    <div style="margin-top: 14px; padding-top: 12px; border-top: 1px dashed #E5E2DC;">
                      <div style="font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #8A8275; margin-bottom: 6px;">
                        Items in this delivery:
                      </div>
                      <ul style="margin: 0 0 0 16px; padding: 0;">
                        ${subOrderItemsHtml}
                      </ul>
                    </div>
                  ` : ''}
                </div>
                ${escrowActionBlockHtml}
                <div style="text-align: center; margin: 24px 0;">
                  <a href="${trackingUrl}" style="background-color: #B65B37; color: #FFFFFF; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 8px; display: inline-block;">
                    ${isDeliveryConfirmationMilestone ? 'Review & Confirm Delivery' : 'View Live Order Tracking'}
                  </a>
                </div>
              </div>
            </div>
          `

          await this.emailService!.sendEmailWithRetry({
            email: tenantEmail,
            subject: isDeliveryConfirmationMilestone
              ? `Action Required (48h): Confirm Your Delivered Order (${orderLabel})`
              : `Order Update: ${eventTitle} (${orderLabel})`,
            html,
            type: 'COMMERCE_FULFILMENT_UPDATE',
          })
        })
        .catch((err) =>
          this.logger.error(`Failed to send milestone email for sub-order ${subOrderUuid}`, err),
        )
    }

    // Trigger completion Thank-You notification & email if completed
    if (
      this.thankYouEmailUseCase &&
      (targetCustomerStatus === 'DELIVERED' || targetCustomerStatus === 'SERVICE_COMPLETED')
    ) {
      this.thankYouEmailUseCase
        .execute(order.id!, subOrder.id!)
        .catch((err) =>
          this.logger.error(`Failed to dispatch thank-you email on completion for order #${order.id}`, err),
        )
    }

    return this.mapToAdminSubOrderDto(updatedSubOrder)
  }

  private mapToAdminSubOrderDto(sub: CommerceVendorSuborder): AdminCommerceSubOrderDto {
    return {
      id: sub.id,
      uuid: sub.uuid,
      subOrderNumber: sub.subOrderNumber,
      customerStatus: sub.customerStatus,
      operationalStatus: sub.operationalStatus,
      subtotalKobo: sub.subtotalKobo.toString(),
      deliveryFeeKobo: sub.deliveryFeeKobo.toString(),
      allocatedDiscountKobo: sub.allocatedDiscountKobo.toString(),
      platformFeeKobo: sub.platformFeeKobo.toString(),
      vendorPayoutKobo: sub.vendorPayoutKobo.toString(),
      carrierName: sub.carrierName,
      trackingNumber: sub.trackingNumber,
      trackingUrl: sub.trackingUrl,
      serviceScheduledAt: sub.serviceScheduledAt,
      serviceWindowNotes: sub.serviceWindowNotes,
      technicianName: sub.technicianName,
      technicianPhone: sub.technicianPhone,
      adminOperationalNotes: sub.adminOperationalNotes,
      deliveredAt: sub.deliveredAt,
      tenantConfirmedAt: sub.tenantConfirmedAt,
      coolingPeriodEndsAt: sub.coolingPeriodEndsAt,
      vendor: {
        id: sub.vendor?.id || sub.vendorId,
        uuid: sub.vendor?.uuid,
        name: sub.vendor?.name || 'Vendor',
        slug: sub.vendor?.slug,
        email: sub.vendor?.email,
        phone: sub.vendor?.phone,
      },
      items: (sub.items || []).map((it: CommerceOrderItem) => ({
        id: it.id,
        uuid: it.uuid,
        offeringId: it.offeringId,
        offeringType: it.offeringType,
        quantity: it.quantity,
        unitPriceKobo: it.unitPriceKobo.toString(),
        totalPriceKobo: it.totalPriceKobo.toString(),
        snapshotData: it.snapshotData,
        createdAt: it.createdAt,
      })),
      fulfilmentEvents: (sub.fulfilmentEvents || []).map((ev: CommerceFulfilmentEvent) => ({
        id: ev.id,
        uuid: ev.uuid,
        status: ev.status,
        title: ev.title,
        description: ev.description,
        isCustomerVisible: ev.isCustomerVisible,
        carrierName: ev.carrierName,
        trackingNumber: ev.trackingNumber,
        serviceDateTime: ev.serviceDateTime,
        actorType: ev.actorType,
        actorId: ev.actorId,
        createdAt: ev.createdAt || new Date(),
      })),
      payableRecord: sub.payableRecord
        ? {
            id: sub.payableRecord.id,
            uuid: sub.payableRecord.uuid,
            status: sub.payableRecord.status,
            grossAmountKobo: sub.payableRecord.grossAmountKobo.toString(),
            commissionKobo: sub.payableRecord.commissionKobo.toString(),
            netPayableKobo: sub.payableRecord.netPayableKobo.toString(),
            bankCode: sub.payableRecord.bankCode,
            accountNumber: sub.payableRecord.accountNumber,
            accountName: sub.payableRecord.accountName,
            eligibleAt: sub.payableRecord.eligibleAt,
            paidAt: sub.payableRecord.paidAt,
          }
        : null,
      createdAt: sub.createdAt,
      updatedAt: sub.updatedAt,
    }
  }
}
