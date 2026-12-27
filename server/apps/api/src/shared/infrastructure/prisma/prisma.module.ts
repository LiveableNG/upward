import { Module, Global } from '@nestjs/common'
import { PrismaService } from './prisma.service'
import { PrismaWaitlistRepository } from './repositories/prisma-waitlist.repository'
import { PrismaUserRepository } from './repositories/prisma-user.repository'
import {
  PrismaSavedLandlordRepository,
  PrismaTransactionRepository,
  PrismaPaymentRequestRepository,
  PrismaSubaccountRepository,
  PrismaWebhookRepository,
  PrismaOverpaymentRepository,
  PrismaBenefitsSubscriptionRepository,
} from './repositories/prisma-payments.repository'
import { PrismaPaymentLineItemRepository } from './repositories/prisma-payment-line-item.repository'
import { PrismaDVAAccountRepository } from './prisma-dva-account.repository'
import {
  PrismaCompanyRepository,
  PrismaCompanyUserRepository,
  PrismaManagerRepository,
  PrismaPlatformRepository,
} from './repositories/prisma-company.repository'
import {
  PrismaPropertyRepository,
  PrismaLocationRepository,
} from './repositories/prisma-property.repository'
import { PrismaRentCycleRepository } from './repositories/prisma-rent-cycle.repository'
import { PrismaContractRepository } from './repositories/prisma-contract.repository'
import { PrismaSupportTicketRepository } from './repositories/prisma-support.repository'
import { PrismaVerificationTokenRepository } from './repositories/prisma-verification-token.repository'
import { PrismaPropertyManagerRepository } from './repositories/prisma-property-manager.repository'
import { PrismaPmPropertyRepository } from './repositories/prisma-pm-property.repository'
import { PrismaPmUnitRepository } from './repositories/prisma-pm-unit.repository'
import { PrismaPmTenantRepository } from './repositories/prisma-pm-tenant.repository'
import { PrismaPmPaymentRequestRepository } from './repositories/prisma-pm-payment-request.repository'
import { PrismaBulkInviteRepository } from './repositories/prisma-bulk-invite.repository'
import { PrismaFeedbackRepository } from './repositories/prisma-feedback.repository'
import { PrismaEmailSequenceRepository } from './repositories/prisma-email-sequence.repository'
import { PrismaPmDocumentRepository } from './repositories/prisma-pm-document.repository'
import { PrismaLandlordRepository } from './repositories/prisma-landlord.repository'
import { PrismaPmLetterheadRepository } from './repositories/prisma-pm-letterhead.repository'
import { PrismaPmSignatureRepository } from './repositories/prisma-pm-signature.repository'
import { PrismaWhatsappSequenceLogRepository } from './repositories/prisma-whatsapp-sequence.repository'
import { PrismaPmSettlementAccountRepository } from './repositories/prisma-pm-settlement-account.repository'
import { PrismaPmSplitProfileRepository } from './repositories/prisma-pm-split-profile.repository'
import { PrismaTenancyPeriodRepository } from './repositories/prisma-tenancy-period.repository'
import { PrismaAllianceProfileRepository } from './repositories/prisma-alliance-profile.repository'
import { PrismaAllianceQualificationRepository } from './repositories/prisma-alliance-qualification.repository'
import { PrismaAlliancePmQualificationRepository } from './repositories/prisma-alliance-pm-qualification.repository'
import { PrismaAllianceListingRepository } from './repositories/prisma-alliance-listing.repository'
import { PrismaAllianceListingMediaRepository } from './repositories/prisma-alliance-listing-media.repository'
import { PrismaAllianceListingTrackerRepository } from './repositories/prisma-alliance-listing-tracker.repository'
import { PrismaAllianceReferralRepository } from './repositories/prisma-alliance-referral.repository'
import { PrismaAllianceCommissionRepository } from './repositories/prisma-alliance-commission.repository'
import { PrismaAllianceRatingRepository } from './repositories/prisma-alliance-rating.repository'
import { PrismaGoalRepository } from './repositories/prisma-goal.repository'
import { PrismaOfferingRepository } from './repositories/prisma-offering.repository'
import { PrismaVoucherRepository } from './repositories/prisma-voucher.repository'
import { PrismaCommerceVendorRepository } from './repositories/prisma-commerce-vendor.repository'
import { PrismaCommerceOrderRepository } from './repositories/prisma-commerce-order.repository'
import { PrismaVendorPayableRepository } from './repositories/prisma-vendor-payable.repository'
import { PrismaCommerceRefundRepository } from './repositories/prisma-commerce-refund.repository'
import { PrismaCommerceDeliveryZoneRepository } from './repositories/prisma-commerce-delivery-zone.repository'
import { GOAL_REPOSITORY } from '../../../domains/goals/goal.repository'
import { OFFERING_REPOSITORY } from '../../../domains/goals/offering.repository'
import { VOUCHER_REPOSITORY } from '../../../domains/vouchers/voucher.repository'
import { VENDOR_REPOSITORY } from '../../../domains/goals/vendor.repository'
import { COMMERCE_ORDER_REPOSITORY } from '../../../domains/commerce/commerce-order.repository'
import { VENDOR_PAYABLE_REPOSITORY } from '../../../domains/commerce/vendor-payable.repository'
import { COMMERCE_REFUND_REPOSITORY } from '../../../domains/commerce/commerce-refund.repository'
import { COMMERCE_DELIVERY_ZONE_REPOSITORY } from '../../../domains/commerce/commerce-delivery-zone.repository'
import { MARKET_LIST_REPOSITORY } from '../../../domains/commerce/market-list.repository'
import { PrismaMarketListRepository } from './repositories/prisma-market-list.repository'
import { COMMERCE_WALLET_REPOSITORY } from '../../../domains/commerce/commerce-wallet.repository'
import { PrismaCommerceWalletRepository } from './repositories/prisma-commerce-wallet.repository'
import {
  ALLIANCE_PROFILE_REPOSITORY,
  ALLIANCE_QUALIFICATION_REPOSITORY,
  ALLIANCE_PM_QUALIFICATION_REPOSITORY,
  ALLIANCE_LISTING_REPOSITORY,
  ALLIANCE_LISTING_MEDIA_REPOSITORY,
  ALLIANCE_LISTING_TRACKER_REPOSITORY,
  ALLIANCE_REFERRAL_REPOSITORY,
  ALLIANCE_COMMISSION_REPOSITORY,
  ALLIANCE_RATING_REPOSITORY,
} from '../../../domains/alliance/alliance.repository.interface'
import { SETTLEMENT_ACCOUNT_REPOSITORY } from '../../../domains/pm/ISettlementAccountRepository'
import { TENANCY_PERIOD_REPOSITORY } from '../../../domains/companies/tenancy-period.repository'

import { PrismaEarlyAccessRepository } from '../../../infrastructure/repositories/prisma-early-access.repository'
import { PrismaUniversityApplicationRepository } from '../../../infrastructure/repositories/prisma-university-application.repository'
import { PrismaUniversityTrafficRepository } from '../../../infrastructure/repositories/prisma-university-traffic.repository'
import { PrismaUniversityReferralRepository } from '../../../infrastructure/repositories/prisma-university-referral.repository'
import { PrismaUniversityHireRequestRepository } from '../../../infrastructure/repositories/prisma-university-hire-request.repository'

import { PaystackGateway } from '../payments/paystack.gateway'
import { EARLY_ACCESS_REPOSITORY } from '../../../domains/early-access/early-access.repository'
import { UNIVERSITY_APPLICATION_REPOSITORY } from '../../../domains/university-application/university-application.repository'
import { UNIVERSITY_TRAFFIC_REPOSITORY } from '../../../domains/university-traffic/university-traffic.repository'
import { UNIVERSITY_REFERRAL_REPOSITORY } from '../../../domains/university-referral/university-referral.repository'
import { UNIVERSITY_HIRE_REQUEST_REPOSITORY } from '../../../domains/university-hire-request/university-hire-request.repository'
import { SESSION_TRACKING_REPOSITORY } from '../../../domains/session-tracking/session-tracking.repository'
import { PrismaSessionTrackingRepository } from './repositories/prisma-session-tracking.repository'
import { APP_VERSION_REPOSITORY } from '../../../domains/app-version/app-version.repository'
import { PrismaAppVersionPolicyRepository } from '../../../infrastructure/repositories/prisma-app-version-policy.repository'
import { WAITLIST_REPOSITORY } from '../../../domains/waitlist/waitlist.repository'
import { USER_REPOSITORY } from '../../../domains/users/user.repository'
import {
  SAVED_LANDLORD_REPOSITORY,
  TRANSACTION_REPOSITORY,
  PAYMENT_GATEWAY,
  PAYMENT_REQUEST_REPOSITORY,
  SUBACCOUNT_REPOSITORY,
  WEBHOOK_REPOSITORY,
  OVERPAYMENT_REPOSITORY,
  PAYMENT_LINE_ITEM_REPOSITORY,
  DVA_ACCOUNT_REPOSITORY,
  BENEFITS_SUBSCRIPTION_REPOSITORY,
} from '../../../domains/payments/payment.repository'
import {
  RENT_DEPOSIT_BALANCE_REPOSITORY,
} from '../../../domains/payments/rent-deposit.repository'
import { PrismaRentDepositBalanceRepository } from './repositories/prisma-rent-deposit-balance.repository'
import {
  COMPANY_REPOSITORY,
  PLATFORM_REPOSITORY,
  COMPANY_USER_REPOSITORY,
  MANAGER_REPOSITORY,
} from '../../../domains/companies/company.repository'
import {
  PROPERTY_REPOSITORY,
  LOCATION_REPOSITORY,
} from '../../../domains/companies/property.repository'
import { RENT_CYCLE_REPOSITORY } from '../../../domains/scoring/rent-cycle.repository'
import { PrismaNotificationRepository } from './repositories/prisma-notification.repository'
import { NOTIFICATION_REPOSITORY } from '../../../domains/notifications/notification.repository'
import { CONTRACT_REPOSITORY } from '../../../domains/contracts/contract.repository'
import { SUPPORT_TICKET_REPOSITORY } from '../../../domains/support/support.repository'
import { VERIFICATION_TOKEN_REPOSITORY } from '../../../domains/auth/verification-token.repository'
import { PROPERTY_MANAGER_REPOSITORY } from '../../../domains/pm/property-manager.repository'
import { PM_LETTERHEAD_REPOSITORY } from '../../../domains/pm/pm-letterhead.repository'
import { PM_SIGNATURE_REPOSITORY } from '../../../domains/pm/pm-signature.repository'
import { PM_PROPERTY_REPOSITORY, PM_UNIT_REPOSITORY, PM_TENANT_REPOSITORY, PM_PAYMENT_REQUEST_REPOSITORY, PM_DOCUMENT_REPOSITORY } from '../../../domains/pm/IPropertyRepository'
import { SPLIT_PROFILE_REPOSITORY } from '../../../domains/pm/ISplitProfileRepository'
import { PM_APPROVAL_REQUEST_REPOSITORY } from '../../../domains/pm/IApprovalRequestRepository'
import { PrismaPmApprovalRequestRepository } from './repositories/prisma-pm-approval-request.repository'
import { PM_LANDLORD_REPOSITORY } from '../../../domains/pm/ILandlordRepository'
import { BULK_INVITE_REPOSITORY } from '../../../domains/pm/IBulkInviteRepository'
import { FEEDBACK_REPOSITORY } from '../../../domains/feedback/feedback.repository'
import { EMAIL_SEQUENCE_REPOSITORY } from '../../../domains/email-sequence/email-sequence.repository.interface'
import { WHATSAPP_SEQUENCE_REPOSITORY } from '../../../domains/whatsapp-sequence/whatsapp-sequence.repository.interface'
import { BULK_IMPORT_JOB_REPOSITORY } from '../../../domains/pm/IBulkImportJobRepository'
import { PrismaBulkImportJobRepository } from '../../../infrastructure/repositories/PrismaBulkImportJobRepository'
import { ConfigService } from '@nestjs/config'
import { KYC_PROVIDER } from '../../../domains/kyc/kyc-provider.interface'
import { KYC_REPOSITORY } from '../../../domains/kyc/kyc.repository'
import { PrismaKycRepository } from './repositories/prisma-kyc.repository'
import { MockKycProvider } from '../kyc/mock-kyc.provider'
import { PremblyKycProvider } from '../kyc/prembly-kyc.provider'
import { MonnifyKycProvider } from '../kyc/monnify-kyc.provider'

import {
  RENT_VAULT_REPOSITORY,
  RENT_ADVANCE_REPOSITORY,
  RENT_SETTLEMENT_REPOSITORY,
  ASSET_MANAGEMENT_PROVIDER,
} from '../../../domains/rent-savings'
import { PrismaRentVaultRepository } from '../../../infrastructure/repositories/prisma-rent-vault.repository'
import { PrismaRentAdvanceRepository } from '../../../infrastructure/repositories/prisma-rent-advance.repository'
import { PrismaRentSettlementRepository } from '../../../infrastructure/repositories/prisma-rent-settlement.repository'
import { ArmConnectInvestmentProvider } from '../../../infrastructure/providers/asset-management/arm-connect-investment.provider'
import { MockInvestmentProvider } from '../../../infrastructure/providers/asset-management/mock-investment.provider'
import { AssetManagementProviderRegistry } from '../../../infrastructure/providers/asset-management/asset-management-provider.registry'

import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service'
import { CO_RESIDENT_REPOSITORY } from '../../../domains/co-residents/co-resident.repository'
import { PrismaCoResidentRepository } from './repositories/prisma-co-resident.repository'

@Global()
@Module({
  providers: [
    PrismaService,
    EncryptionService,
    {
      provide: WAITLIST_REPOSITORY,
      useClass: PrismaWaitlistRepository,
    },
    {
      provide: USER_REPOSITORY,
      useClass: PrismaUserRepository,
    },
    {
      provide: SAVED_LANDLORD_REPOSITORY,
      useClass: PrismaSavedLandlordRepository,
    },
    {
      provide: TRANSACTION_REPOSITORY,
      useClass: PrismaTransactionRepository,
    },
    {
      provide: PAYMENT_GATEWAY,
      useClass: PaystackGateway,
    },
    {
      provide: PAYMENT_REQUEST_REPOSITORY,
      useClass: PrismaPaymentRequestRepository,
    },
    {
      provide: NOTIFICATION_REPOSITORY,
      useClass: PrismaNotificationRepository,
    },
    {
      provide: COMPANY_REPOSITORY,
      useClass: PrismaCompanyRepository,
    },
    {
      provide: PLATFORM_REPOSITORY,
      useClass: PrismaPlatformRepository,
    },
    {
      provide: COMPANY_USER_REPOSITORY,
      useClass: PrismaCompanyUserRepository,
    },
    {
      provide: MANAGER_REPOSITORY,
      useClass: PrismaManagerRepository,
    },
    {
      provide: PROPERTY_REPOSITORY,
      useClass: PrismaPropertyRepository,
    },
    {
      provide: CO_RESIDENT_REPOSITORY,
      useClass: PrismaCoResidentRepository,
    },
    {
      provide: LOCATION_REPOSITORY,
      useClass: PrismaLocationRepository,
    },
    {
      provide: RENT_CYCLE_REPOSITORY,
      useClass: PrismaRentCycleRepository,
    },
    {
      provide: SUBACCOUNT_REPOSITORY,
      useClass: PrismaSubaccountRepository,
    },
    {
      provide: WEBHOOK_REPOSITORY,
      useClass: PrismaWebhookRepository,
    },
    {
      provide: OVERPAYMENT_REPOSITORY,
      useClass: PrismaOverpaymentRepository,
    },
    {
      provide: CONTRACT_REPOSITORY,
      useClass: PrismaContractRepository,
    },
    {
      provide: SUPPORT_TICKET_REPOSITORY,
      useClass: PrismaSupportTicketRepository,
    },
    {
      provide: PAYMENT_LINE_ITEM_REPOSITORY,
      useClass: PrismaPaymentLineItemRepository,
    },
    {
      provide: VERIFICATION_TOKEN_REPOSITORY,
      useClass: PrismaVerificationTokenRepository,
    },
    {
      provide: PROPERTY_MANAGER_REPOSITORY,
      useClass: PrismaPropertyManagerRepository,
    },
    {
      provide: PM_APPROVAL_REQUEST_REPOSITORY,
      useClass: PrismaPmApprovalRequestRepository,
    },
    {
      provide: PM_PROPERTY_REPOSITORY,
      useClass: PrismaPmPropertyRepository,
    },
    {
      provide: PM_UNIT_REPOSITORY,
      useClass: PrismaPmUnitRepository,
    },
    {
      provide: PM_TENANT_REPOSITORY,
      useClass: PrismaPmTenantRepository,
    },
    {
      provide: PM_PAYMENT_REQUEST_REPOSITORY,
      useClass: PrismaPmPaymentRequestRepository,
    },
    {
      provide: PM_DOCUMENT_REPOSITORY,
      useClass: PrismaPmDocumentRepository,
    },
    {
      provide: BULK_INVITE_REPOSITORY,
      useClass: PrismaBulkInviteRepository,
    },
    {
      provide: FEEDBACK_REPOSITORY,
      useClass: PrismaFeedbackRepository,
    },
    {
      provide: PM_LANDLORD_REPOSITORY,
      useClass: PrismaLandlordRepository,
    },
    {
      provide: DVA_ACCOUNT_REPOSITORY,
      useClass: PrismaDVAAccountRepository,
    },
    {
      provide: BENEFITS_SUBSCRIPTION_REPOSITORY,
      useClass: PrismaBenefitsSubscriptionRepository,
    },
    {
      provide: PM_LETTERHEAD_REPOSITORY,
      useClass: PrismaPmLetterheadRepository,
    },
    {
      provide: PM_SIGNATURE_REPOSITORY,
      useClass: PrismaPmSignatureRepository,
    },
    {
      provide: EMAIL_SEQUENCE_REPOSITORY,
      useClass: PrismaEmailSequenceRepository,
    },
    {
      provide: WHATSAPP_SEQUENCE_REPOSITORY,
      useClass: PrismaWhatsappSequenceLogRepository,
    },
    {
      provide: BULK_IMPORT_JOB_REPOSITORY,
      useClass: PrismaBulkImportJobRepository,
    },
    {
      provide: EARLY_ACCESS_REPOSITORY,
      useClass: PrismaEarlyAccessRepository,
    },
    {
      provide: UNIVERSITY_APPLICATION_REPOSITORY,
      useClass: PrismaUniversityApplicationRepository,
    },
    {
      provide: UNIVERSITY_TRAFFIC_REPOSITORY,
      useClass: PrismaUniversityTrafficRepository,
    },
    {
      provide: UNIVERSITY_REFERRAL_REPOSITORY,
      useClass: PrismaUniversityReferralRepository,
    },
    {
      provide: UNIVERSITY_HIRE_REQUEST_REPOSITORY,
      useClass: PrismaUniversityHireRequestRepository,
    },
    {
      provide: SETTLEMENT_ACCOUNT_REPOSITORY,
      useClass: PrismaPmSettlementAccountRepository,
    },
    {
      provide: SPLIT_PROFILE_REPOSITORY,
      useClass: PrismaPmSplitProfileRepository,
    },
    {
      provide: RENT_DEPOSIT_BALANCE_REPOSITORY,
      useClass: PrismaRentDepositBalanceRepository,
    },
    {
      provide: TENANCY_PERIOD_REPOSITORY,
      useClass: PrismaTenancyPeriodRepository,
    },
    {
      provide: ALLIANCE_PROFILE_REPOSITORY,
      useClass: PrismaAllianceProfileRepository,
    },
    {
      provide: ALLIANCE_QUALIFICATION_REPOSITORY,
      useClass: PrismaAllianceQualificationRepository,
    },
    {
      provide: ALLIANCE_PM_QUALIFICATION_REPOSITORY,
      useClass: PrismaAlliancePmQualificationRepository,
    },
    {
      provide: ALLIANCE_LISTING_REPOSITORY,
      useClass: PrismaAllianceListingRepository,
    },
    {
      provide: ALLIANCE_LISTING_MEDIA_REPOSITORY,
      useClass: PrismaAllianceListingMediaRepository,
    },
    {
      provide: ALLIANCE_LISTING_TRACKER_REPOSITORY,
      useClass: PrismaAllianceListingTrackerRepository,
    },
    {
      provide: ALLIANCE_REFERRAL_REPOSITORY,
      useClass: PrismaAllianceReferralRepository,
    },
    {
      provide: ALLIANCE_COMMISSION_REPOSITORY,
      useClass: PrismaAllianceCommissionRepository,
    },
    {
      provide: ALLIANCE_RATING_REPOSITORY,
      useClass: PrismaAllianceRatingRepository,
    },
    {
      provide: SESSION_TRACKING_REPOSITORY,
      useClass: PrismaSessionTrackingRepository,
    },
    {
      provide: APP_VERSION_REPOSITORY,
      useClass: PrismaAppVersionPolicyRepository,
    },
    {
      provide: GOAL_REPOSITORY,
      useClass: PrismaGoalRepository,
    },
    {
      provide: OFFERING_REPOSITORY,
      useClass: PrismaOfferingRepository,
    },
    {
      provide: VOUCHER_REPOSITORY,
      useClass: PrismaVoucherRepository,
    },
    {
      provide: VENDOR_REPOSITORY,
      useClass: PrismaCommerceVendorRepository,
    },
    {
      provide: COMMERCE_ORDER_REPOSITORY,
      useClass: PrismaCommerceOrderRepository,
    },
    {
      provide: VENDOR_PAYABLE_REPOSITORY,
      useClass: PrismaVendorPayableRepository,
    },
    {
      provide: COMMERCE_REFUND_REPOSITORY,
      useClass: PrismaCommerceRefundRepository,
    },
    {
      provide: COMMERCE_DELIVERY_ZONE_REPOSITORY,
      useClass: PrismaCommerceDeliveryZoneRepository,
    },
    {
      provide: MARKET_LIST_REPOSITORY,
      useClass: PrismaMarketListRepository,
    },
    {
      provide: COMMERCE_WALLET_REPOSITORY,
      useClass: PrismaCommerceWalletRepository,
    },
    {
      provide: KYC_REPOSITORY,
      useClass: PrismaKycRepository,
    },
    {
      provide: KYC_PROVIDER,
      useFactory: (configService: ConfigService) => {
        const configured = (configService.get<string>('KYC_PROVIDER') || '').toLowerCase()
        const hasPrembly = Boolean(configService.get<string>('PREMBLY_API_KEY'))
        const provider = configured || (hasPrembly ? 'prembly' : 'monnify')
        if (provider === 'prembly') {
          return new PremblyKycProvider(configService)
        }
        if (provider === 'mock') {
          return new MockKycProvider()
        }
        return new MonnifyKycProvider(configService)
      },
      inject: [ConfigService],
    },
    PrismaRentVaultRepository,
    PrismaRentAdvanceRepository,
    PrismaRentSettlementRepository,
    ArmConnectInvestmentProvider,
    MockInvestmentProvider,
    AssetManagementProviderRegistry,
    {
      provide: RENT_VAULT_REPOSITORY,
      useClass: PrismaRentVaultRepository,
    },
    {
      provide: RENT_ADVANCE_REPOSITORY,
      useClass: PrismaRentAdvanceRepository,
    },
    {
      provide: RENT_SETTLEMENT_REPOSITORY,
      useClass: PrismaRentSettlementRepository,
    },
    {
      provide: ASSET_MANAGEMENT_PROVIDER,
      useFactory: (registry: AssetManagementProviderRegistry) => registry.getProvider(),
      inject: [AssetManagementProviderRegistry],
    },
  ],
  exports: [
    PrismaService,
    EncryptionService,
    GOAL_REPOSITORY,
    OFFERING_REPOSITORY,
    VENDOR_REPOSITORY,
    COMMERCE_ORDER_REPOSITORY,
    VENDOR_PAYABLE_REPOSITORY,
    COMMERCE_REFUND_REPOSITORY,
    COMMERCE_DELIVERY_ZONE_REPOSITORY,
    MARKET_LIST_REPOSITORY,
    COMMERCE_WALLET_REPOSITORY,
    APP_VERSION_REPOSITORY,
    SESSION_TRACKING_REPOSITORY,
    WAITLIST_REPOSITORY,
    USER_REPOSITORY,
    SAVED_LANDLORD_REPOSITORY,
    TRANSACTION_REPOSITORY,
    PAYMENT_GATEWAY,
    PAYMENT_REQUEST_REPOSITORY,
    NOTIFICATION_REPOSITORY,
    COMPANY_REPOSITORY,
    PLATFORM_REPOSITORY,
    COMPANY_USER_REPOSITORY,
    MANAGER_REPOSITORY,
    PROPERTY_REPOSITORY,
    CO_RESIDENT_REPOSITORY,
    LOCATION_REPOSITORY,
    RENT_CYCLE_REPOSITORY,
    SUBACCOUNT_REPOSITORY,
    WEBHOOK_REPOSITORY,
    OVERPAYMENT_REPOSITORY,
    CONTRACT_REPOSITORY,
    SUPPORT_TICKET_REPOSITORY,
    PAYMENT_LINE_ITEM_REPOSITORY,
    VERIFICATION_TOKEN_REPOSITORY,
    PROPERTY_MANAGER_REPOSITORY,
    PM_APPROVAL_REQUEST_REPOSITORY,
    PM_PROPERTY_REPOSITORY,
    PM_UNIT_REPOSITORY,
    PM_TENANT_REPOSITORY,
    PM_PAYMENT_REQUEST_REPOSITORY,
    PM_DOCUMENT_REPOSITORY,
    BULK_INVITE_REPOSITORY,
    FEEDBACK_REPOSITORY,
    PM_LANDLORD_REPOSITORY,
    DVA_ACCOUNT_REPOSITORY,
    BENEFITS_SUBSCRIPTION_REPOSITORY,
    PM_LETTERHEAD_REPOSITORY,
    PM_SIGNATURE_REPOSITORY,
    EMAIL_SEQUENCE_REPOSITORY,
    WHATSAPP_SEQUENCE_REPOSITORY,
    BULK_IMPORT_JOB_REPOSITORY,
    EARLY_ACCESS_REPOSITORY,
    UNIVERSITY_APPLICATION_REPOSITORY,
    UNIVERSITY_TRAFFIC_REPOSITORY,
    UNIVERSITY_REFERRAL_REPOSITORY,
    UNIVERSITY_HIRE_REQUEST_REPOSITORY,
    SETTLEMENT_ACCOUNT_REPOSITORY,
    SPLIT_PROFILE_REPOSITORY,
    RENT_DEPOSIT_BALANCE_REPOSITORY,
    TENANCY_PERIOD_REPOSITORY,
    ALLIANCE_PROFILE_REPOSITORY,
    ALLIANCE_QUALIFICATION_REPOSITORY,
    ALLIANCE_PM_QUALIFICATION_REPOSITORY,
    ALLIANCE_LISTING_REPOSITORY,
    ALLIANCE_LISTING_MEDIA_REPOSITORY,
    ALLIANCE_LISTING_TRACKER_REPOSITORY,
    ALLIANCE_REFERRAL_REPOSITORY,
    ALLIANCE_COMMISSION_REPOSITORY,
    ALLIANCE_RATING_REPOSITORY,
    KYC_REPOSITORY,
    KYC_PROVIDER,
    RENT_VAULT_REPOSITORY,
    RENT_ADVANCE_REPOSITORY,
    RENT_SETTLEMENT_REPOSITORY,
    ASSET_MANAGEMENT_PROVIDER,
    AssetManagementProviderRegistry,
    VOUCHER_REPOSITORY,
  ],
})
export class PrismaModule {}
