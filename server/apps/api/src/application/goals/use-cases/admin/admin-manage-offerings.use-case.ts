import { Inject, Injectable, Optional } from '@nestjs/common'
import {
  OFFERING_REPOSITORY,
  Offering,
  OfferingRepository,
} from '../../../../domains/goals/offering.repository'
import {
  MARKET_LIST_REPOSITORY,
  MarketListRepository,
} from '../../../../domains/commerce/market-list.repository'
import { NotificationService } from '../../../../shared/infrastructure/common/notification.service'
import { EmailService } from '../../../../shared/infrastructure/email/email.service'
import { SmsService } from '../../../../shared/infrastructure/sms/sms.service'
import { EncryptionService } from '../../../../shared/infrastructure/common/encryption.service'
import { notifyCustomerCommerceMilestone } from '../../../commerce/utils/commerce-comms.helper'
import {
  CreateOfferingDto,
  OfferingQueryDto,
  UpdateOfferingDto,
} from '../../dto/offering.dto'

@Injectable()
export class AdminManageOfferingsUseCase {
  constructor(
    @Inject(OFFERING_REPOSITORY)
    private readonly offeringRepo: OfferingRepository,
    @Optional()
    @Inject(MARKET_LIST_REPOSITORY)
    private readonly marketListRepo?: MarketListRepository,
    @Optional()
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly emailService?: EmailService,
    @Optional()
    private readonly smsService?: SmsService,
    @Optional()
    private readonly encryption?: EncryptionService,
  ) {}

  async list(query?: OfferingQueryDto): Promise<{ items: Offering[]; total: number }> {
    const res = await this.offeringRepo.findOfferings(query)
    const items = res.items.map((item: any) => ({
      ...item,
      compareAtPrice: item.maxPrice ?? item.compareAtPrice,
    }))
    return { items, total: res.total }
  }

  async getById(id: number): Promise<Offering | null> {
    const item: any = await this.offeringRepo.findOfferingById(id)
    if (!item) return null
    return {
      ...item,
      compareAtPrice: item.maxPrice ?? item.compareAtPrice,
    }
  }

  async create(dto: CreateOfferingDto): Promise<Offering> {
    const { media, packageItems, slug, compareAtPrice, isDeliverable, isPublished, ...offeringData } = dto
    let cleanType = offeringData.type as string
    if (cleanType === 'SERVICE_INDIVIDUAL') cleanType = 'SERVICE'
    if (cleanType === 'SERVICE_PACKAGE') cleanType = 'PACKAGE'

    const mappedPackageItems = packageItems?.map((p) => ({
      componentId: p.componentId,
      quantity: p.quantity ?? 1,
      isOptional: p.isOptional,
      overridePrice: p.overridePrice,
    }))

    const mappedMedia = media?.map((m) => ({
      mediaUrl: m.mediaUrl || m.url || '',
      mimeType: m.mimeType || 'image/jpeg',
      sortOrder: m.sortOrder ?? 0,
      isPrimary: m.isPrimary ?? m.isCover ?? false,
    })).filter((m) => Boolean(m.mediaUrl))

    const maxPrice = offeringData.maxPrice !== undefined ? offeringData.maxPrice : compareAtPrice

    const cleanData: any = {
      ...offeringData,
      maxPrice: maxPrice !== undefined ? maxPrice : undefined,
      type: cleanType as any,
      status: offeringData.status || (isPublished !== undefined ? (isPublished ? 'PUBLISHED' : 'DRAFT') : undefined),
      deliveryAvailable: offeringData.deliveryAvailable ?? isDeliverable ?? true,
    }

    const created: any = await this.offeringRepo.createOffering(cleanData, mappedMedia, mappedPackageItems)
    return {
      ...created,
      compareAtPrice: created.maxPrice ?? created.compareAtPrice,
    }
  }

  async update(id: number, dto: UpdateOfferingDto): Promise<Offering> {
    const { media, packageItems, ...patch } = dto as any
    if (patch.type === 'SERVICE_INDIVIDUAL') patch.type = 'SERVICE'
    if (patch.type === 'SERVICE_PACKAGE') patch.type = 'PACKAGE'
    if (dto.isDeliverable !== undefined && dto.deliveryAvailable === undefined) {
      patch.deliveryAvailable = dto.isDeliverable
    }
    if (dto.isPublished !== undefined && !dto.status) {
      patch.status = dto.isPublished ? 'PUBLISHED' : 'DRAFT'
    }
    if (dto.compareAtPrice !== undefined && dto.maxPrice === undefined) {
      patch.maxPrice = dto.compareAtPrice
    }
    delete patch.slug
    delete patch.compareAtPrice
    delete patch.isDeliverable
    delete patch.isPublished

    let mappedMedia: any[] | undefined
    if (media !== undefined) {
      mappedMedia = Array.isArray(media)
        ? media
            .map((m: any, idx: number) => ({
              mediaUrl: m.mediaUrl || m.url || '',
              mimeType: m.mimeType || 'image/jpeg',
              sortOrder: m.sortOrder ?? idx,
              isPrimary: m.isPrimary ?? m.isCover ?? idx === 0,
            }))
            .filter((m: any) => Boolean(m.mediaUrl))
        : []
    }

    const previousOffering = await this.offeringRepo.findOfferingById(id)
    const updated: any = await this.offeringRepo.updateOffering(id, patch, mappedMedia)

    // Notify Market List holders asynchronously if the offering's price changed
    if (
      this.marketListRepo &&
      previousOffering?.price != null &&
      updated?.price != null &&
      Number(previousOffering.price) !== Number(updated.price)
    ) {
      void this.notifyMarketListPriceChange(
        id,
        updated.title || previousOffering.title,
        Number(previousOffering.price),
        Number(updated.price),
      ).catch(() => {})
    }

    return {
      ...updated,
      compareAtPrice: updated.maxPrice ?? updated.compareAtPrice,
    }
  }

  private safeDecrypt(val?: string | null): string | null {
    if (!val) return null
    if (!this.encryption) return val
    try {
      return this.encryption.decrypt(val)
    } catch {
      return val
    }
  }

  private async notifyMarketListPriceChange(
    offeringId: number,
    title: string,
    oldPriceNgn: number,
    newPriceNgn: number,
  ) {
    if (!this.marketListRepo) return
    const items = await this.marketListRepo.findByOfferingId(offeringId)
    if (items.length === 0) return

    const now = new Date()
    const newPriceKobo = BigInt(Math.round(newPriceNgn * 100))

    for (const item of items) {
      if (item.cycleCutoffAt.getTime() <= now.getTime()) continue
      const email = this.safeDecrypt(item.user?.email)
      const phone = this.safeDecrypt(item.user?.phone)
      const firstName = this.safeDecrypt(item.user?.firstName) || 'there'
      const cutoffStr = item.cycleCutoffAt.toLocaleDateString('en-NG', {
        month: 'short',
        day: 'numeric',
        timeZone: 'Africa/Lagos',
      })

      if (newPriceKobo < item.lockedUnitPriceKobo) {
        // Price dropped! Automatically drop the user's locked price too
        const prevNgn = Math.round(Number(item.lockedUnitPriceKobo) / 100)
        await this.marketListRepo.updateItem(item.id, {
          previousUnitPriceKobo: item.lockedUnitPriceKobo,
          lockedUnitPriceKobo: newPriceKobo,
          lockedQuantity: item.quantity,
          priceChangeDirection: 'DOWN',
          priceChangedAt: now,
        })

        await notifyCustomerCommerceMilestone({
          notificationService: this.notificationService,
          emailService: this.emailService,
          smsService: this.smsService,
          userId: item.userId,
          userEmail: email,
          userPhone: phone,
          title: `Price Dropped on ${title}!`,
          message: `Good news! "${title}" in your Market List just dropped from ₦${prevNgn.toLocaleString('en-NG')} to ₦${newPriceNgn.toLocaleString('en-NG')}. Your list total has been updated automatically.`,
          emailSubject: `Price Drop Alert: ${title} is now ₦${newPriceNgn.toLocaleString('en-NG')}`,
          emailLines: [
            `Hi ${firstName},`,
            `Great news — <strong>${title}</strong> in your Market List just dropped from <s>₦${prevNgn.toLocaleString('en-NG')}</s> to <strong>₦${newPriceNgn.toLocaleString('en-NG')}</strong>.`,
            `We've automatically applied the lower price to your list. Pay before <strong>${cutoffStr}</strong> to lock it in!`,
          ],
          url: '/dashboard/lifestyle?category=market&marketList=open',
          ctaLabel: 'View Lower Price',
          type: 'MARKET_LIST_PRICE_DROP',
        })
      } else if (newPriceKobo > item.lockedUnitPriceKobo) {
        // Price rose! Remind them their original quantity is still protected until cutoff
        const lockedNgn = Math.round(Number(item.lockedUnitPriceKobo) / 100)
        const savedNgn = (newPriceNgn - lockedNgn) * item.lockedQuantity

        await notifyCustomerCommerceMilestone({
          notificationService: this.notificationService,
          emailService: this.emailService,
          smsService: this.smsService,
          userId: item.userId,
          userEmail: email,
          userPhone: phone,
          title: `Your price is protected on ${title}`,
          message: `"${title}" just went up to ₦${newPriceNgn.toLocaleString('en-NG')}, but your ${item.lockedQuantity} unit(s) stay locked at ₦${lockedNgn.toLocaleString('en-NG')} (saving ₦${savedNgn.toLocaleString('en-NG')}) if you pay before ${cutoffStr}!`,
          emailSubject: `Price Increase Alert: Keep your ₦${savedNgn.toLocaleString('en-NG')} lock on ${title}`,
          emailLines: [
            `Hi ${firstName},`,
            `The market price for <strong>${title}</strong> just increased to <strong>₦${newPriceNgn.toLocaleString('en-NG')}</strong>.`,
            `Because you already added it to your Market List, your original <strong>${item.lockedQuantity} unit(s)</strong> stay protected at <strong>₦${lockedNgn.toLocaleString('en-NG')}</strong> — saving you <strong>₦${savedNgn.toLocaleString('en-NG')}</strong>.`,
            `Complete payment before <strong>${cutoffStr}</strong> so your price doesn't reset after cutoff.`,
          ],
          url: '/dashboard/lifestyle?category=market&marketList=open',
          ctaLabel: `Lock In ₦${lockedNgn.toLocaleString('en-NG')} Now`,
          type: 'MARKET_LIST_PRICE_LOCK_ALERT',
        })
      }
    }
  }

  async delete(id: number): Promise<void> {
    return this.offeringRepo.deleteOffering(id)
  }

  async setPackageItems(
    packageId: number,
    items: Array<{ componentId: number; quantity: number; isOptional?: boolean; overridePrice?: number }>,
  ) {
    return this.offeringRepo.setPackageItems(packageId, items)
  }
}
