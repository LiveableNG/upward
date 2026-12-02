import { Inject, Injectable } from '@nestjs/common'
import {
  COMMERCE_ORDER_REPOSITORY,
  CommerceOrder,
  CommerceOrderRepository,
  CommerceVendorSuborder,
} from '../../../../domains/commerce/commerce-order.repository'
import {
  AdminCommerceOrderSummaryDto,
  AdminGetCommerceOrdersFilterDto,
} from '../../dto/admin-commerce.dto'

@Injectable()
export class AdminGetCommerceOrdersUseCase {
  constructor(
    @Inject(COMMERCE_ORDER_REPOSITORY)
    private readonly orderRepo: CommerceOrderRepository,
  ) {}

  async execute(filter: AdminGetCommerceOrdersFilterDto): Promise<{
    items: AdminCommerceOrderSummaryDto[]
    total: number
    skip: number
    take: number
  }> {
    const skip = filter.skip ?? 0
    const take = filter.take ?? 50
    const startDate = filter.startDate ? new Date(filter.startDate) : undefined
    const endDate = filter.endDate ? new Date(filter.endDate) : undefined

    const { items, total } = await this.orderRepo.findAdminOrders({
      status: filter.status,
      paymentStatus: filter.paymentStatus,
      vendorId: filter.vendorId,
      search: filter.search,
      startDate,
      endDate,
      skip,
      take,
    })

    return {
      items: items.map((o: CommerceOrder) => this.mapToAdminSummary(o)),
      total,
      skip,
      take,
    }
  }

  private mapToAdminSummary(order: CommerceOrder): AdminCommerceOrderSummaryDto {
    const subOrders = order.subOrders || []
    return {
      id: order.id!,
      uuid: order.uuid,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      currency: order.currency,
      itemsSubtotalKobo: order.itemsSubtotalKobo.toString(),
      deliveryFeeKobo: order.deliveryFeeKobo.toString(),
      taxKobo: order.taxKobo.toString(),
      discountKobo: order.discountKobo.toString(),
      totalAmountKobo: order.totalAmountKobo.toString(),
      recipientName: order.recipientName || '',
      recipientPhone: order.recipientPhone || '',
      deliveryAddress: order.deliveryAddress || '',
      deliveryNotes: order.deliveryNotes,
      paymentReference: order.paymentReference,
      paidAt: order.paidAt,
      customer: {
        id: order.user?.id || order.userId,
        uuid: order.user?.uuid || '',
        email: order.user?.email || '',
        firstName: order.user?.firstName,
        lastName: order.user?.lastName,
        phone: order.user?.phone,
      },
      subOrdersCount: subOrders.length,
      subOrders: subOrders.map((sub: CommerceVendorSuborder) => {
        const confirmEvent = (sub.fulfilmentEvents || []).find(
          (ev: any) => ev.status === 'RECEIVED_CONFIRMED',
        )
        let customerRating: number | null = null
        let customerFeedback: string | null = null
        if (confirmEvent?.description) {
          const ratingMatch = confirmEvent.description.match(/(\d+)★/)
          if (ratingMatch?.[1]) customerRating = Number(ratingMatch[1])
          const feedbackMatch = confirmEvent.description.match(/:\s*"([^"]+)"/)
          if (feedbackMatch?.[1]) customerFeedback = feedbackMatch[1]
        }

        return {
          id: sub.id,
          uuid: sub.uuid,
          subOrderNumber: sub.subOrderNumber,
          vendorName: sub.vendor?.name || 'Vendor',
          vendor: sub.vendor
            ? {
                id: sub.vendor.id,
                name: sub.vendor.name,
                slug: sub.vendor.slug,
                email: sub.vendor.email,
                phone: sub.vendor.phone,
              }
            : undefined,
          customerStatus: sub.customerStatus,
          operationalStatus: sub.operationalStatus,
          carrierName: sub.carrierName,
          trackingNumber: sub.trackingNumber,
          trackingUrl: sub.trackingUrl,
          serviceScheduledAt: sub.serviceScheduledAt,
          serviceWindowNotes: sub.serviceWindowNotes,
          technicianName: sub.technicianName,
          technicianPhone: sub.technicianPhone,
          adminOperationalNotes: sub.adminOperationalNotes,
          quoteNotes: sub.quoteNotes,
          quotedAt: sub.quotedAt,
          serviceRating: sub.serviceRating ?? customerRating,
          serviceReviewComment: sub.serviceReviewComment ?? customerFeedback,
          reviewedAt: sub.reviewedAt,
          customerRating: sub.serviceRating ?? customerRating,
          customerFeedback: sub.serviceReviewComment ?? customerFeedback,
          tenantConfirmedAt: sub.tenantConfirmedAt || confirmEvent?.createdAt || null,
          messages: (sub.messages || []).map((msg) => ({
            uuid: msg.uuid,
            senderType: msg.senderType,
            senderName: msg.senderName,
            message: msg.message,
            createdAt: msg.createdAt || new Date(),
          })),
          subtotalKobo: sub.subtotalKobo.toString(),
          deliveryFeeKobo: sub.deliveryFeeKobo?.toString() || '0',
          platformFeeKobo: sub.platformFeeKobo?.toString() || '0',
          vendorPayoutKobo: sub.vendorPayoutKobo.toString(),
          items: (sub.items || []).map((it) => {
            const snap = (it.snapshotData as Record<string, any>) || {}
            const off = (it as any).offering
            const finalTitle = snap.title || snap.name || off?.title || 'Merchandise Item'
            const offeringImage =
              off?.imageUrl ||
              off?.media?.find((m: any) => m.isPrimary)?.mediaUrl ||
              off?.media?.[0]?.mediaUrl ||
              null
            const finalImage = snap.thumbnailUrl || snap.imageUrl || offeringImage || null

            return {
              id: it.id,
              uuid: it.uuid,
              offeringId: it.offeringId,
              offeringType: it.offeringType,
              quantity: it.quantity,
              title: finalTitle,
              thumbnailUrl: finalImage,
              unitPriceKobo: it.unitPriceKobo.toString(),
              totalPriceKobo: it.totalPriceKobo.toString(),
              escrowAmountKobo: (it.escrowAmountKobo ?? 0n).toString(),
              confirmationStatus: it.confirmationStatus || 'PENDING',
              confirmedAt: it.confirmedAt || null,
              issueReason: it.issueReason || null,
              issueNotes: it.issueNotes || null,
              snapshotData: {
                ...snap,
                title: finalTitle,
                thumbnailUrl: finalImage,
              },
            }
          }),
        }
      }),
      createdAt: order.createdAt || new Date(),
      updatedAt: order.updatedAt || new Date(),
    }
  }
}
