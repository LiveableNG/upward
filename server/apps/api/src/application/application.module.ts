import { Module } from '@nestjs/common'
import { AdminAuditEventHandler } from './events/handlers/admin-audit.handler'
import { EmailLogEventHandler } from './events/handlers/email-log.handler'
import { InteractionHandler } from './events/handlers/interaction.handler'
import { PaymentWebhookHandler } from './events/handlers/payment-webhook.handler'
import { PaymentPostActionsHandler } from './events/handlers/payment-post-actions.handler'
import { CredibilityWebhookHandler } from './events/handlers/credibility-webhook.handler'
import { S3Module } from '../shared/infrastructure/common/s3/s3.module'
import { ReceiptModule } from '../shared/infrastructure/common/receipt/receipt.module'
import { WebhookService } from '../shared/infrastructure/common/webhook/webhook.service'
import { BulkInviteService } from '../shared/infrastructure/common/bulk-invite.service'
import { EncryptionService } from '../shared/infrastructure/common/encryption.service'
import { KYCModule } from '../shared/infrastructure/common/kyc/kyc.module'
import { UnifiedReminderService } from '../shared/infrastructure/common/reminder.service'
import { PaymentConfigurationService } from '../shared/infrastructure/common/payment-config.service'
import { PlatformRatesService } from '../shared/infrastructure/common/platform-rates.service'
import { RentalPeriodService } from './services/rental-period.service'

// Goal Domain Use Cases
import { GetGoalCategoriesUseCase } from './goals/use-cases/get-goal-categories.use-case'
import { GetGoalsUseCase } from './goals/use-cases/get-goals.use-case'
import { GetGoalDetailUseCase } from './goals/use-cases/get-goal-detail.use-case'
import { GetUserGoalsUseCase } from './goals/use-cases/get-user-goals.use-case'
import { SetUserGoalsUseCase } from './goals/use-cases/set-user-goals.use-case'
import { UpdateUserGoalUseCase } from './goals/use-cases/update-user-goal.use-case'
import { RemoveUserGoalUseCase } from './goals/use-cases/remove-user-goal.use-case'
import { CreateCustomGoalUseCase } from './goals/use-cases/create-custom-goal.use-case'
import { ToggleGoalActionUseCase } from './goals/use-cases/toggle-goal-action.use-case'
import { SubmitGoalQuestionnaireUseCase } from './goals/use-cases/submit-goal-questionnaire.use-case'
import { GetOfferingsUseCase } from './goals/use-cases/get-offerings.use-case'
import { CreditSignupVoucherUseCase } from './vouchers/use-cases/credit-signup-voucher.use-case'
import { AdminGrantVoucherUseCase } from './vouchers/use-cases/admin-grant-voucher.use-case'
import { AdminReverseVoucherUseCase } from './vouchers/use-cases/admin-reverse-voucher.use-case'
import { AwardFirstTopupVoucherPackUseCase } from './vouchers/use-cases/award-first-topup-voucher-pack.use-case'
import { GetUserVoucherSummaryUseCase } from './vouchers/use-cases/get-user-voucher-summary.use-case'
import { GetOfferingDetailUseCase } from './goals/use-cases/get-offering-detail.use-case'
import { AdminManageCategoriesUseCase } from './goals/use-cases/admin/admin-manage-categories.use-case'
import { AdminManageGoalsUseCase } from './goals/use-cases/admin/admin-manage-goals.use-case'
import { AdminManageActionTemplatesUseCase } from './goals/use-cases/admin/admin-manage-action-templates.use-case'
import { AdminManageCollectionsUseCase } from './goals/use-cases/admin/admin-manage-collections.use-case'
import { AdminManageOfferingsUseCase } from './goals/use-cases/admin/admin-manage-offerings.use-case'
import { AdminManageVendorsUseCase } from './goals/use-cases/admin/admin-manage-vendors.use-case'
import { AdminGetGoalsOverviewUseCase } from './goals/use-cases/admin/admin-get-goals-overview.use-case'

// Commerce Domain Use Cases
import { PreviewCommerceOrderUseCase } from './commerce/use-cases/preview-commerce-order.use-case'
import { CreateCommerceOrderUseCase } from './commerce/use-cases/create-commerce-order.use-case'
import { GetMarketListUseCase } from './commerce/use-cases/get-market-list.use-case'
import { AddToMarketListUseCase } from './commerce/use-cases/add-to-market-list.use-case'
import { UpdateMarketListItemUseCase } from './commerce/use-cases/update-market-list-item.use-case'
import { UpdateMarketListScheduleUseCase } from './commerce/use-cases/update-market-list-schedule.use-case'
import { RemoveMarketListItemUseCase } from './commerce/use-cases/remove-market-list-item.use-case'
import { ClearMarketListUseCase } from './commerce/use-cases/clear-market-list.use-case'
import { CheckoutMarketListUseCase } from './commerce/use-cases/checkout-market-list.use-case'
import { AdminGetMarketListInsightsUseCase } from './commerce/use-cases/admin/admin-get-market-list-insights.use-case'
import { GetCommerceWalletUseCase } from './commerce/use-cases/get-commerce-wallet.use-case'
import { InitializeCommerceWalletFundingUseCase } from './commerce/use-cases/initialize-commerce-wallet-funding.use-case'
import { VerifyCommerceWalletFundingUseCase } from './commerce/use-cases/verify-commerce-wallet-funding.use-case'
import { PayCommerceOrderWithWalletUseCase } from './commerce/use-cases/pay-commerce-order-with-wallet.use-case'
import { AdminResolveEscrowItemUseCase } from './commerce/use-cases/admin/admin-resolve-escrow-item.use-case'
import { GetTenantOrdersUseCase } from './commerce/use-cases/get-tenant-orders.use-case'
import { GetTenantOrderDetailUseCase } from './commerce/use-cases/get-tenant-order-detail.use-case'
import { CancelExpiredCommerceOrdersUseCase } from './commerce/use-cases/cancel-expired-commerce-orders.use-case'
import { InitializeCommercePaymentUseCase } from './commerce/use-cases/initialize-commerce-payment.use-case'
import { VerifyCommercePaymentUseCase } from './commerce/use-cases/verify-commerce-payment.use-case'
import { ConfirmCommercePaymentUseCase } from './commerce/use-cases/confirm-commerce-payment.use-case'
import { AdminGetCommerceOrdersUseCase } from './commerce/use-cases/admin/admin-get-commerce-orders.use-case'
import { AdminGetCommerceOrderDetailUseCase } from './commerce/use-cases/admin/admin-get-commerce-order-detail.use-case'
import { AdminCancelCommerceOrderUseCase } from './commerce/use-cases/admin/admin-cancel-commerce-order.use-case'
import { AdminSetServiceQuoteUseCase } from './commerce/use-cases/admin/admin-set-service-quote.use-case'
import { CreateServiceQuoteOrderUseCase } from './commerce/use-cases/create-service-quote-order.use-case'
import { PostCommerceOrderMessageUseCase } from './commerce/use-cases/post-commerce-order-message.use-case'
import { DeclineServiceQuoteUseCase } from './commerce/use-cases/decline-service-quote.use-case'
import { DeleteAbandonedCommerceOrderUseCase } from './commerce/use-cases/delete-abandoned-commerce-order.use-case'
import { AdminUpdateSubOrderFulfilmentUseCase } from './commerce/use-cases/admin/admin-update-sub-order-fulfilment.use-case'
import { TenantConfirmSubOrderReceiptUseCase } from './commerce/use-cases/tenant-confirm-sub-order-receipt.use-case'
import { GetCommerceReceiptPdfUseCase } from './commerce/use-cases/get-commerce-receipt-pdf.use-case'
import { SendCommerceReceiptEmailUseCase } from './commerce/use-cases/send-commerce-receipt-email.use-case'
import { SendCommerceThankYouEmailUseCase } from './commerce/use-cases/send-commerce-thank-you-email.use-case'
import { CreateCommerceDisputeUseCase } from './commerce/use-cases/create-commerce-dispute.use-case'
import { CreateCommerceInquiryUseCase } from './commerce/use-cases/create-commerce-inquiry.use-case'
import { AdminResolveCommerceDisputeUseCase } from './commerce/use-cases/admin/admin-resolve-commerce-dispute.use-case'
import { AdminGetCommerceDisputesUseCase } from './commerce/use-cases/admin/admin-get-commerce-disputes.use-case'
import { GetDeliveryZonesUseCase } from './commerce/use-cases/get-delivery-zones.use-case'
import { AdminCreateDeliveryZoneUseCase } from './commerce/use-cases/admin/admin-create-delivery-zone.use-case'
import { AdminUpdateDeliveryZoneUseCase } from './commerce/use-cases/admin/admin-update-delivery-zone.use-case'
import { AdminToggleDeliveryZoneUseCase } from './commerce/use-cases/admin/admin-toggle-delivery-zone.use-case'
import { AdminDeleteDeliveryZoneUseCase } from './commerce/use-cases/admin/admin-delete-delivery-zone.use-case'

// Use Cases
import { DeleteAdminUseCase } from './use-cases/admin/delete-admin.use-case'
import { GetAdminsUseCase } from './use-cases/admin/get-admins.use-case'
import { CreateAdminUseCase } from './use-cases/admin/create-admin.use-case'
import { DemoteAdminUseCase } from './use-cases/admin/demote-admin.use-case'
import { PromoteAdminUseCase } from './use-cases/admin/promote-admin.use-case'
import { ChangeAdminRoleUseCase } from './use-cases/admin/change-admin-role.use-case'
import { ChangeAdminPasswordUseCase } from './use-cases/admin/change-admin-password.use-case'
import { SearchUsersUseCase } from './use-cases/admin/search-users.use-case'
import { GetAdminUserDetailUseCase } from './use-cases/admin/get-admin-user-detail.use-case'
import { GetTenantAdminNotesUseCase } from './use-cases/admin/get-tenant-admin-notes.use-case'
import { CreateTenantAdminNoteUseCase } from './use-cases/admin/create-tenant-admin-note.use-case'
import { DeleteTenantAdminNoteUseCase } from './use-cases/admin/delete-tenant-admin-note.use-case'
import { GetAdminRentHistoryRequestsUseCase } from './use-cases/admin/get-admin-rent-history-requests.use-case'
import { GetAdminPmDetailUseCase } from './use-cases/admin/get-admin-pm-detail.use-case'
import { GetAdminCompaniesUseCase } from './use-cases/admin/get-admin-companies.use-case'
import { UpdateCompanyOnboardingConfigUseCase } from './use-cases/admin/update-company-onboarding-config.use-case'
import { ResetPendingConnectionUseCase } from './use-cases/admin/reset-pending-connection.use-case'
import { ResendPendingConnectionUseCase } from './use-cases/admin/resend-pending-connection.use-case'
import { UpdateAdminUserUseCase } from './use-cases/admin/update-admin-user.use-case'
import { UpdateAdminPmUseCase } from './use-cases/admin/update-admin-pm.use-case'
import { SendAdminNotificationUseCase } from './use-cases/admin/send-admin-notification.use-case'
import { ManagePmSubscriptionUseCase } from './use-cases/admin/manage-pm-subscription.use-case'
import { GetEligibleDeletionUsersUseCase } from './use-cases/admin/get-eligible-deletion-users.use-case'
import { DeleteUserDataUseCase } from './use-cases/admin/delete-user-data.use-case'
import { NotifyEligibleDeletionAccountsUseCase } from './use-cases/admin/notify-eligible-deletion-accounts.use-case'
import {
  GetFeeOverridesUseCase,
  UpsertFeeOverrideUseCase,
  DeleteFeeOverrideUseCase,
  SearchFeeTargetsUseCase,
} from './use-cases/admin/fee-overrides.use-cases'
import {
  GetAreaPriceGuideUseCase,
  GetAreaPriceGuideStatesUseCase,
  CreateAreaPriceGuideUseCase,
  UpdateAreaPriceGuideUseCase,
  DeleteAreaPriceGuideUseCase,
  BulkUpsertAreaPriceGuideUseCase,
} from './use-cases/admin/area-price-guide.use-cases'
import { GetAppActivityLogsUseCase } from './use-cases/admin/get-app-activity-logs.use-case'
import { GetAppActivityStatsUseCase } from './use-cases/admin/get-app-activity-stats.use-case'
import { GetRentalExperimentStatsUseCase } from './use-cases/admin/get-rental-experiment-stats.use-case'
import { AbExperimentService } from '../shared/infrastructure/experiment/ab-experiment.service'
import { GetInternalAccountsUseCase } from './use-cases/admin/get-internal-accounts.use-case'
import { ToggleInternalAccountUseCase } from './use-cases/admin/toggle-internal-account.use-case'
import { SyncTenantUseCase } from './use-cases/admin/sync-tenant.use-case'
import { GetInvitationTrackerUseCase } from './use-cases/admin/get-invitation-tracker.use-case'
import { UpdateAdminDetailsUseCase } from './use-cases/admin/update-admin-details.use-case'
import { GetEmailClickTrackingStatsUseCase } from './use-cases/admin/get-email-click-tracking-stats.use-case'
import {
  GetSettlementStatsUseCase,
  GetSettlementBatchesUseCase,
  GetFlaggedSettlementsUseCase,
  GetSettlementTransactionsUseCase,
  ResolveFlaggedSettlementUseCase,
} from './use-cases/admin/admin-settlements.use-cases'
import {
  GetArmPortfolioStatsUseCase,
  GetArmCustomersUseCase,
  GetArmTransactionsUseCase,
  GetArmJobsUseCase,
  RetryArmJobUseCase,
  GetArmTransactionLiveStatusUseCase,
  GetAdminArmCustomerDocumentUseCase,
} from './use-cases/admin/admin-arm.use-cases'
import {
  GetAdminSavingsLedgerUseCase,
  SimulateDailyNavAccrualUseCase,
} from './use-cases/admin/admin-savings-ledger.use-case'
import { GetAdminInsuranceLedgerUseCase } from './use-cases/admin/admin-insurance-ledger.use-case'
import {
  GetSavingsCashbackOverviewUseCase,
  UpsertSavingsCashbackCampaignUseCase,
  CreditSavingsCashbackUseCase,
} from './use-cases/admin/admin-savings-cashback.use-cases'

import { JoinWaitlistUseCase } from './use-cases/waitlist/join-waitlist.use-case'
import { GetInviteDataUseCase } from './use-cases/invite/get-invite-data.use-case'
import { RequestInviteOTPUseCase } from './use-cases/invite/request-invite-otp.use-case'
import { AcceptInviteUseCase } from './use-cases/invite/accept-invite.use-case'
import { GetWaitlistUseCase } from './use-cases/waitlist/get-waitlist.use-case'
import { UpdateWaitlistUserUseCase } from './use-cases/waitlist/update-waitlist-user.use-case'
import { DeleteWaitlistUserUseCase } from './use-cases/waitlist/delete-waitlist-user.use-case'
import { BulkDeleteWaitlistUsersUseCase } from './use-cases/waitlist/bulk-delete-waitlist-users.use-case'
import { GetWaitlistFilterOptionsUseCase } from './use-cases/waitlist/get-waitlist-filter-options.use-case'
import { GetWaitlistCountUseCase } from './use-cases/waitlist/get-waitlist-count.use-case'
import { GetWaitlistByEmailUseCase } from './use-cases/waitlist/get-waitlist-by-email.use-case'
import { UnsubscribeWaitlistUseCase } from './use-cases/waitlist/unsubscribe-waitlist.use-case'
import { SubmitStudentEarlyAccessUseCase } from './use-cases/early-access/submit-student-early-access.use-case'
import { SubmitLandlordEarlyAccessUseCase } from './use-cases/early-access/submit-landlord-early-access.use-case'
import {
  GetEarlyAccessStatsUseCase,
  GetEarlyAccessEntriesUseCase,
  DeleteEarlyAccessEntryUseCase,
} from './use-cases/early-access/get-early-access-admin.use-case'
import { SubmitUniversityApplicationUseCase } from './use-cases/university-application/submit-university-application.use-case'
import { SubmitUniversityApplicationVideoUseCase } from './use-cases/university-application/submit-university-application-video.use-case'
import { PayUniversityApplicationBalanceUseCase } from './use-cases/university-application/pay-university-application-balance.use-case'
import { SubmitUniversityReferralsUseCase } from './use-cases/university-referral/submit-university-referrals.use-case'
import {
  GetUniversityReferralStatsUseCase,
  GetUniversityReferralsAdminUseCase,
  UpdateUniversityReferralAdminUseCase,
  DeleteUniversityReferralAdminUseCase,
} from './use-cases/university-referral/get-university-referrals-admin.use-case'
import { SubmitUniversityHireRequestUseCase } from './use-cases/university-hire-request/submit-university-hire-request.use-case'
import { GetUniversityHireRequestsAdminUseCase } from './use-cases/university-hire-request/get-university-hire-requests-admin.use-case'
import { UpdateUniversityHireRequestAdminUseCase } from './use-cases/university-hire-request/update-university-hire-request-admin.use-case'
import { DeleteUniversityHireRequestAdminUseCase } from './use-cases/university-hire-request/delete-university-hire-request-admin.use-case'
import { SendUniversityApplicationDailyDigestUseCase } from './use-cases/university-application/send-university-application-daily-digest.use-case'
import {
  GetUniversityApplicationStatsUseCase,
  GetUniversityApplicationsUseCase,
  UpdateUniversityApplicationStatusUseCase,
  DeleteUniversityApplicationUseCase,
} from './use-cases/university-application/get-university-applications-admin.use-case'
import { TrackUniversityVisitUseCase } from './use-cases/university-traffic/track-university-visit.use-case'
import {
  GetUniversityTrafficSourcesAdminUseCase,
  GetUniversityTrafficStatsAdminUseCase,
  GetUniversitySourceVisitsAdminUseCase,
} from './use-cases/university-traffic/get-university-traffic-sources-admin.use-case'
import { CreateUniversityTrafficSourceUseCase } from './use-cases/university-traffic/create-university-traffic-source.use-case'
import {
  UpdateUniversityTrafficSourceUseCase,
  DeleteUniversityTrafficSourceUseCase,
} from './use-cases/university-traffic/update-university-traffic-source.use-case'

import { GetSessionsUseCase } from './use-cases/sessions/get-sessions.use-case'
import { CreateSessionUseCase } from './use-cases/sessions/create-session.use-case'
import { UpdateSessionUseCase } from './use-cases/sessions/update-session.use-case'
import { DeleteSessionUseCase } from './use-cases/sessions/delete-session.use-case'
import { MarkAttendanceUseCase } from './use-cases/sessions/mark-attendance.use-case'
import { ChangeUserSessionUseCase } from './use-cases/sessions/change-user-session.use-case'

import { GetWaitlistAnalyticsUseCase } from './use-cases/analytics/get-waitlist-analytics.use-case'
import { GetPerformanceMetricsUseCase } from './use-cases/analytics/get-performance-metrics.use-case'
import { GetRevenueMetricsUseCase } from './use-cases/analytics/get-revenue-metrics.use-case'
import { GetWaitlistMetricsUseCase } from './use-cases/analytics/get-waitlist-metrics.use-case'
import { GetSignedUpMetricsUseCase } from './use-cases/analytics/get-signed-up-metrics.use-case'
import { GetInvitedMetricsUseCase } from './use-cases/analytics/get-invited-metrics.use-case'
import { GetPmMetricsUseCase } from './use-cases/analytics/get-pm-metrics.use-case'
import { GetDropOffAnalysisUseCase } from './use-cases/analytics/get-drop-off-analysis.use-case'
import { GetAbStatsUseCase } from './use-cases/analytics/get-ab-stats.use-case'
import { SendDailyReportUseCase } from './use-cases/analytics/send-daily-report.use-case'
import { TrackInteractionUseCase } from './use-cases/analytics/track-interaction.use-case'
import { IngestSessionEventsUseCase } from './use-cases/analytics/ingest-session-events.use-case'
import { EndSessionUseCase } from './use-cases/analytics/end-session.use-case'
import { GetSessionFunnelsUseCase } from './use-cases/analytics/get-session-funnels.use-case'
import { GetSessionExplorerUseCase } from './use-cases/analytics/get-session-explorer.use-case'
import { GetUniqueUserSessionsUseCase } from './use-cases/analytics/get-unique-user-sessions.use-case'

import { SendBulkEmailUseCase } from './use-cases/email/send-bulk-email.use-case'
import { ResendConfirmationEmailUseCase } from './use-cases/email/resend-confirmation-email.use-case'
import { GetEmailLogsUseCase } from './use-cases/email/get-email-logs.use-case'
import { ResolveEmailClickUseCase } from './use-cases/email/resolve-email-click.use-case'
import { TrackEmailOpenUseCase } from './use-cases/email/track-email-open.use-case'
import { GetSystemEmailUseCase } from './use-cases/email/get-system-email.use-case'
import { UpsertSystemEmailUseCase } from './use-cases/email/upsert-system-email.use-case'
import { SendTestEmailsUseCase } from './use-cases/email/send-test-emails.use-case'
import { RetryEmailUseCase } from './use-cases/email/retry-email.use-case'
import { EmailBatchRetryManager } from './use-cases/email/email-batch-retry-manager.service'
import { RetryBatchEmailsUseCase } from './use-cases/email/retry-batch-emails.use-case'
import { BulkEmailWorkerService } from './use-cases/email/bulk-email-worker.service'
import { BulkEmailProcessor } from './use-cases/email/bulk-email.processor'
import { GetBulkEmailCampaignsUseCase } from './use-cases/email/get-bulk-email-campaigns.use-case'
import { GetBulkEmailCampaignDetailUseCase } from './use-cases/email/get-bulk-email-campaign-detail.use-case'
import { RetryBulkEmailCampaignFailedUseCase } from './use-cases/email/retry-bulk-email-campaign-failed.use-case'
import { ControlBulkEmailCampaignUseCase } from './use-cases/email/control-bulk-email-campaign.use-case'
import { PruneCommunicationLogsUseCase } from './use-cases/email/prune-communication-logs.use-case'
import { GetEmailRecipientsDirectoryUseCase } from './use-cases/email/get-email-recipients-directory.use-case'

import { GetErrorLogsUseCase } from './use-cases/system/get-error-logs.use-case'
import { ResolveErrorUseCase } from './use-cases/system/resolve-error.use-case'
import { ClearErrorLogsUseCase } from './use-cases/system/clear-error-logs.use-case'
import { SubmitDemoRequestUseCase } from './use-cases/system/submit-demo-request.use-case'
import { CheckAppVersionUseCase } from './use-cases/system/check-app-version.use-case'
import { GetAppVersionPoliciesUseCase } from './use-cases/system/get-app-version-policies.use-case'
import { UpdateAppVersionPolicyUseCase } from './use-cases/system/update-app-version-policy.use-case'
import { ToggleAppForceUpdateUseCase } from './use-cases/system/toggle-app-force-update.use-case'
import { GetDemoRequestsUseCase } from './use-cases/admin/get-demo-requests.use-case'
import { UpdateDemoRequestStatusUseCase } from './use-cases/admin/update-demo-request-status.use-case'
import { GetAdminHomeRequestsUseCase } from './use-cases/admin/get-admin-home-requests.use-case'
import { UpdateAdminHomeRequestStatusUseCase } from './use-cases/admin/update-admin-home-request-status.use-case'

import { GetCampaignsUseCase } from './use-cases/campaign/get-campaigns.use-case'
import { GetCampaignByWeekUseCase } from './use-cases/campaign/get-campaign-by-week.use-case'
import { UpsertCampaignUseCase } from './use-cases/campaign/upsert-campaign.use-case'
import { DeleteCampaignUseCase } from './use-cases/campaign/delete-campaign.use-case'
import { ToggleCampaignUseCase } from './use-cases/campaign/toggle-campaign.use-case'
import { PreviewCampaignAudienceUseCase } from './use-cases/campaign/preview-campaign-audience.use-case'
import { RunTuesdayCampaignUseCase } from './use-cases/campaign/run-tuesday-campaign.use-case'
import { CreateFairnessStoryUseCase } from './use-cases/fairness-story/create-fairness-story.use-case'
import { GetFairnessStoriesUseCase } from './use-cases/fairness-story/get-fairness-stories.use-case'
import { DeleteFairnessStoryUseCase } from './use-cases/fairness-story/delete-fairness-story.use-case'
import { GetStoryUploadUrlsUseCase } from './use-cases/fairness-story/get-story-upload-urls.use-case'
import { GetAdminLogsUseCase } from './use-cases/admin-log/get-admin-logs.use-case'
import { LogAdminActionUseCase } from './use-cases/admin-log/log-admin-action.use-case'
import { GetWebhookLogsUseCase } from './use-cases/admin/get-webhook-logs.use-case'
import { GetAdminLoginSessionsUseCase } from './use-cases/admin/get-admin-login-sessions.use-case'
import { GetPmVerificationsUseCase } from './use-cases/admin/pm-verification/get-pm-verifications.use-case'
import { ApprovePmVerificationUseCase } from './use-cases/admin/pm-verification/approve-pm-verification.use-case'
import { RejectPmVerificationUseCase } from './use-cases/admin/pm-verification/reject-pm-verification.use-case'
import { GetDevEmailsAdminUseCase } from './use-cases/admin/dev-email/get-dev-emails.use-case'
import { GetDevEmailDetailsAdminUseCase } from './use-cases/admin/dev-email/get-dev-email-details.use-case'
import { ClearDevEmailsAdminUseCase } from './use-cases/admin/dev-email/clear-dev-emails.use-case'
import { RetryWebhookUseCase } from './use-cases/admin/retry-webhook.use-case'
import { GetCountriesUseCase } from './use-cases/location/get-countries.use-case'
import { GetCitiesUseCase } from './use-cases/location/get-cities.use-case'
import { GetStatesUseCase } from './use-cases/location/get-states.use-case'
import { CompleteUserProfileUseCase } from './use-cases/user/complete-user-profile.use-case'
import { GetPublicProfileUseCase } from './use-cases/user/get-public-profile.use-case'
import { CalculateRentScoreUseCase } from './use-cases/user/calculate-rent-score.use-case'
import { GetAvatarUploadUrlUseCase } from './use-cases/user/get-avatar-upload-url.use-case'
import { IngestPastRecordsUseCase } from './use-cases/user/ingest-past-records.use-case'
import { RequestCredibilityRecordsUseCase } from './use-cases/user/request-credibility-records.use-case'
import { GetCredibilityRequestsUseCase } from './use-cases/user/get-credibility-requests.use-case'
import { CheckSlugAvailabilityUseCase } from './use-cases/user/check-slug-availability.use-case'
import { VerifyBvnUseCase } from './use-cases/user/verify-bvn.use-case'
import { AcceptTermsUseCase } from './use-cases/user/accept-terms.use-case'
import { GetCredibilityRequestDetailsUseCase } from './use-cases/external/get-credibility-request-details.use-case'
import { FulfillCredibilityRequestUseCase } from './use-cases/external/fulfill-credibility-request.use-case'
import { SingleInviteUseCase } from './use-cases/external/single-invite.use-case'
import { GenerateKYCReportPdfUseCase } from './use-cases/user/generate-kyc-report-pdf.use-case'
import { RequestDataDeletionUseCase } from './use-cases/user/request-data-deletion.use-case'
import { DeleteUserAccountUseCase } from './use-cases/user/delete-user-account.use-case'
import { RequestDeleteAccountOtpUseCase } from './use-cases/user/request-delete-account-otp.use-case'
import { CreatePlatformUseCase } from './use-cases/platform/create-platform.use-case'
import { CreateExternalPaymentRequestUseCase } from './use-cases/external/create-payment-request.use-case'
import { GetPublicPaymentDetailsUseCase } from './use-cases/external/get-public-payment.use-case'
import { ConfirmExternalPaymentUseCase } from './use-cases/external/confirm-payment.use-case'
import { ResolveExternalPendingRefundUseCase } from './use-cases/external/resolve-external-refund.use-case'
import { AddPropertyUseCase } from './use-cases/external/add-property.use-case'
import { IdentifyExternalPropertyUseCase } from './use-cases/external/identify-property.use-case'
import { RenewPropertyUseCase } from './use-cases/external/renew-property.use-case'
import { CancelExternalPaymentRequestUseCase } from './use-cases/external/cancel-payment-request.use-case'
import { UpdateExternalPaymentRequestUseCase } from './use-cases/external/update-payment-request.use-case'
import { IngestExternalRentHistoryUseCase } from './use-cases/external/ingest-external-rent-history.use-case'
import { VerifyAndAssignExternalPropertyUseCase } from './use-cases/external/verify-and-assign-property.use-case'
import { ProcessScheduledExternalPaymentRequestsUseCase } from './use-cases/external/process-scheduled-payments.use-case'
import { UpdatePmProfileUseCase } from './use-cases/pm/update-pm-profile.use-case'
import { UpdatePmBankInfoUseCase } from './use-cases/pm/update-pm-bank-info.use-case'
import { ChangePmPasswordUseCase } from './use-cases/pm/change-pm-password.use-case'
import { GetPmAvatarUploadUrlUseCase } from './use-cases/pm/get-pm-avatar-upload-url.use-case'
import { UploadPmAvatarUseCase } from './use-cases/pm/upload-pm-avatar.use-case'
import { GetPmLetterheadUploadUrlUseCase } from './use-cases/pm/get-pm-letterhead-upload-url.use-case'
import { UploadPmLetterheadUseCase } from './use-cases/pm/upload-pm-letterhead.use-case'
import { CreatePropertyUseCase } from './pm/use-cases/create-property.use-case'
import { UpdatePropertyUseCase } from './pm/use-cases/update-property.use-case'
import { DeletePropertyUseCase } from './pm/use-cases/delete-property.use-case'
import { GetPmPropertiesUseCase } from './pm/use-cases/get-pm-properties.use-case'
import { GetPmDashboardSummaryUseCase } from './pm/use-cases/get-pm-dashboard-summary.use-case'
import { GetPmPropertyUseCase } from './pm/use-cases/get-pm-property.use-case'
import { BulkCreateUnitsUseCase } from './pm/use-cases/bulk-create-units.use-case'
import { GetPmUnitsUseCase } from './pm/use-cases/get-pm-units.use-case'
import { GetUnitUseCase } from './pm/use-cases/get-unit.use-case'
import { UpdateUnitUseCase } from './pm/use-cases/update-unit.use-case'
import { DeleteUnitUseCase } from './pm/use-cases/delete-unit.use-case'
import { GetUnitPaymentsUseCase } from './pm/use-cases/get-unit-payments.use-case'
import { AddUnitPaymentUseCase } from './pm/use-cases/add-unit-payment.use-case'
import { UploadPaymentReceiptUseCase } from './pm/use-cases/upload-payment-receipt.use-case'
import { GetPaymentReceiptFileUseCase } from './pm/use-cases/get-payment-receipt-file.use-case'
import { GetPropertyImageUploadUrlUseCase } from './pm/use-cases/get-property-image-upload-url.use-case'
import { UploadPropertyImageUseCase } from './pm/use-cases/upload-property-image.use-case'
import { GetPmTenantsUseCase } from './pm/use-cases/tenants/get-pm-tenants.use-case'
import { InviteTenantUseCase } from './pm/use-cases/tenants/invite-tenant.use-case'
import { CreateTenantUseCase } from './pm/use-cases/tenants/create-tenant.use-case'
import { LookupUserUseCase } from './pm/use-cases/tenants/lookup-user.use-case'
import { GetTenantUseCase } from './pm/use-cases/tenants/get-tenant.use-case'
import { AssignTenantToUnitUseCase } from './pm/use-cases/tenants/assign-tenant-to-unit.use-case'

import { GetPmReceiptSettingsUseCase } from './pm/use-cases/receipt-settings/get-pm-receipt-settings.use-case'
import { UpdatePmReceiptSettingsUseCase } from './pm/use-cases/receipt-settings/update-pm-receipt-settings.use-case'
import { PreviewPmReceiptUseCase } from './pm/use-cases/receipt-settings/preview-pm-receipt.use-case'
import { UploadPmReceiptLogoUseCase } from './pm/use-cases/receipt-settings/upload-pm-receipt-logo.use-case'
import { UpdateTenantUseCase } from './pm/use-cases/tenants/update-tenant.use-case'
import { SyncUnitToUpwardUseCase } from './pm/use-cases/units/sync-unit.use-case'
import { CreatePmPaymentRequestUseCase } from './pm/use-cases/payments/create-pm-payment-request.use-case'
import { GeneratePmDvaUseCase } from './pm/use-cases/payments/generate-pm-dva.use-case'
import { PmTenancyAssignedListener } from './pm/events/pm-tenancy-assigned.listener'
import { GetPmPaymentRequestsUseCase } from './pm/use-cases/payments/get-pm-payment-requests.use-case'
import { GetPmPaymentRequestUseCase } from './pm/use-cases/payments/get-pm-payment-request.use-case'
import { ResendPmPaymentRequestUseCase } from './pm/use-cases/payments/resend-pm-payment-request.use-case'
import { UpdatePmPaymentRequestUseCase } from './pm/use-cases/payments/update-pm-payment-request.use-case'
import { CancelPmPaymentRequestUseCase } from './pm/use-cases/payments/cancel-pm-payment-request.use-case'
import { ProcessScheduledPmPaymentRequestsUseCase } from './pm/use-cases/payments/process-scheduled-payment-requests.use-case'
import { GetOrCreateSubscriptionUseCase } from './pm/use-cases/subscription/get-or-create-subscription.use-case'
import { GetOrCreateWalletUseCase } from './pm/use-cases/subscription/get-or-create-wallet.use-case'
import { GetPmDvaUseCase } from './pm/use-cases/subscription/get-pm-dva.use-case'
import { SelectSubscriptionTierUseCase } from './pm/use-cases/subscription/select-subscription-tier.use-case'
import { TopUpWalletUseCase } from './pm/use-cases/subscription/top-up-wallet.use-case'
import { GetWalletTransactionsUseCase } from './pm/use-cases/subscription/get-wallet-transactions.use-case'
import { ResolvePendingRefundUseCase } from './pm/use-cases/payments/resolve-refund.use-case'
import { GetPmDocumentsUseCase } from './pm/use-cases/documents/get-pm-documents.use-case'
import { GetTenantUploadedDocumentsUseCase } from './pm/use-cases/documents/get-tenant-uploaded-documents.use-case'
import { SaveDocumentTemplateUseCase } from './pm/use-cases/documents/save-document-template.use-case'
import { SendDocumentUseCase } from './pm/use-cases/documents/send-document.use-case'
import { SendBulkDocumentUseCase } from './pm/use-cases/documents/send-bulk-document.use-case'
import { GenerateDocumentPdfUseCase } from './pm/use-cases/documents/generate-document-pdf.use-case'
import { SendToTenantVaultUseCase } from './pm/use-cases/documents/send-to-tenant-vault.use-case'
import { GetPendingCredibilityRequestsUseCase } from './pm/use-cases/get-pending-credibility-requests.use-case'
import { BulkCreateTenantRecordsUseCase } from './pm/use-cases/bulk-create-tenant-records.use-case'
import { BulkInviteTenantsUseCase } from './pm/use-cases/tenants/bulk-invite-tenants.use-case'
import { GetPendingJoinRequestsUseCase } from './pm/use-cases/tenants/get-pending-join-requests.use-case'
import { DismissJoinRequestUseCase } from './pm/use-cases/tenants/dismiss-join-request.use-case'
import { ResolveDuplicateJoinRequestUseCase } from './pm/use-cases/tenants/resolve-duplicate-join-request.use-case'
import { BulkFullImportUseCase } from './pm/use-cases/bulk-full-import.use-case'
import { InviteTeamMemberUseCase } from './pm/use-cases/team/invite-team-member.use-case'
import { ResendTeamInviteUseCase } from './pm/use-cases/team/resend-team-invite.use-case'
import { GetApprovalRequestsUseCase } from './pm/use-cases/approvals/get-approval-requests.use-case'
import { ResolveApprovalRequestUseCase } from './pm/use-cases/approvals/resolve-approval-request.use-case'
import { GetTeamMembersUseCase } from './pm/use-cases/team/get-team-members.use-case'
import { TransferTeamPropertiesUseCase } from './pm/use-cases/team/transfer-team-properties.use-case'
import { UpdateTeamMemberPermissionsUseCase } from './pm/use-cases/team/update-team-member-permissions.use-case'
import { RevokeTeamMemberUseCase } from './pm/use-cases/team/revoke-team-member.use-case'
import { GetTeamActivityDashboardUseCase } from './pm/use-cases/team/get-team-activity-dashboard.use-case'
import { GetCollaboratorActivitiesUseCase } from './pm/use-cases/team/get-collaborator-activities.use-case'
import { SendLandlordReportUseCase } from './pm/use-cases/send-landlord-report.use-case'
import { ActivityLogService } from '../shared/application/activity-log.service'
import { GetLandlordReportsUseCase } from './pm/use-cases/get-landlord-reports.use-case'
import { GetLandlordReportUseCase } from './pm/use-cases/get-landlord-report.use-case'
import { PmBulkRentReminderUseCase } from './pm/use-cases/pm-bulk-rent-reminder.use-case'
import { UpdateRentPaymentUseCase } from './pm/use-cases/update-rent-payment.use-case'
import { DeleteRentPaymentUseCase } from './pm/use-cases/delete-rent-payment.use-case'
import { AcceptPmTermsUseCase } from './pm/use-cases/accept-pm-terms.use-case'
import { GetSettlementAccountsUseCase } from './pm/use-cases/settlement-accounts/get-settlement-accounts.use-case'
import { CreateSettlementAccountUseCase } from './pm/use-cases/settlement-accounts/create-settlement-account.use-case'
import { UpdateSettlementAccountUseCase } from './pm/use-cases/settlement-accounts/update-settlement-account.use-case'
import { SetDefaultSettlementAccountUseCase } from './pm/use-cases/settlement-accounts/set-default-settlement-account.use-case'
import { DeleteSettlementAccountUseCase } from './pm/use-cases/settlement-accounts/delete-settlement-account.use-case'
import { LinkPropertiesToSettlementAccountUseCase } from './pm/use-cases/settlement-accounts/link-properties-to-settlement-account.use-case'
import { ConfigurePropertySettlementSplitUseCase } from './pm/use-cases/properties/configure-property-settlement-split.use-case'
import { GetPropertySettlementSplitUseCase } from './pm/use-cases/properties/get-property-settlement-split.use-case'
import { GetSplitProfilesUseCase } from './pm/use-cases/split-profiles/get-split-profiles.use-case'
import { CreateSplitProfileUseCase } from './pm/use-cases/split-profiles/create-split-profile.use-case'
import { UpdateSplitProfileUseCase } from './pm/use-cases/split-profiles/update-split-profile.use-case'
import { DeleteSplitProfileUseCase } from './pm/use-cases/split-profiles/delete-split-profile.use-case'
import { AttachSplitProfileUseCase } from './pm/use-cases/split-profiles/attach-split-profile.use-case'
import { AssignPropertyRoutingUseCase } from './pm/use-cases/split-profiles/assign-property-routing.use-case'
import { SubmitFeedbackUseCase } from './use-cases/feedback/submit-feedback.use-case'
import { GetFeedbackAdminUseCase } from './use-cases/feedback/get-feedback-admin.use-case'
import { GetFeedbackStatsAdminUseCase } from './use-cases/feedback/get-feedback-stats-admin.use-case'
import { SubmitHomeRequestUseCase } from './use-cases/home-request/submit-home-request.use-case'
import { BudgetGuidanceUseCase } from './use-cases/home-request/budget-guidance.use-case'
import { SendHomeRequestDigestUseCase } from './use-cases/home-request/send-home-request-digest.use-case'
import { SendPmDailyBriefingUseCase } from './pm/use-cases/send-pm-daily-briefing.use-case'
import {
  GetPmHomeRequestUseCase,
  ListPmHomeRequestsUseCase,
  RevealPmHomeRequestContactUseCase,
} from './pm/use-cases/home-requests/pm-home-request.use-cases'
import { BulkAddRentHistoryUseCase } from './pm/use-cases/bulk-add-rent-history.use-case'
import { MarkCredibilityRequestDoneUseCase } from './pm/use-cases/mark-credibility-request-done.use-case'
import { GetLandlordPortfolioUseCase } from './pm/use-cases/landlord/get-landlord-portfolio.use-case'
import { LandlordChangePasswordUseCase } from './pm/use-cases/landlord/landlord-change-password.use-case'
import { LandlordService } from './pm/services/landlord.service'
import { GetPmLandlordsUseCase } from './pm/use-cases/landlord/get-pm-landlords.use-case'
import { CreatePmLandlordUseCase } from './pm/use-cases/landlord/create-pm-landlord.use-case'
import { GetLandlordPropertyDetailsUseCase } from './pm/use-cases/landlord/get-landlord-property-details.use-case'
import { GetElevatedLandlordPmUseCase } from './pm/use-cases/landlord/get-elevated-landlord-pm.use-case'
import {
  GetPmNotificationsUseCase,
  MarkPmNotificationReadUseCase,
  MarkAllPmNotificationsReadUseCase,
  GetUnreadPmPopupsUseCase,
} from './pm/use-cases/notifications/pm-notification.use-cases'
import {
  GetDocumentSignatureContextUseCase,
  UploadPmSignatureUseCase,
  GetPmSignaturesUseCase,
  SavePmSignatureUseCase,
  SetDefaultPmSignatureUseCase,
  DeletePmSignatureUseCase,
  GetDocumentLetterheadContextUseCase,
  GetPmLetterheadsUseCase,
  SavePmLetterheadUseCase,
  SetDefaultPmLetterheadUseCase,
  UpdatePmLetterheadUseCase,
  DeletePmLetterheadUseCase,
} from './pm/use-cases/branding'
import { SubmitPmVerificationUseCase } from './pm/use-cases/verification/submit-pm-verification.use-case'
import { GetPmVerificationStatusUseCase } from './pm/use-cases/verification/get-pm-verification-status.use-case'

import { RejectCredibilityRequestUseCase } from './use-cases/external/reject-credibility-request.use-case'
import {
  CreateBlogPostUseCase,
  DeleteBlogPostUseCase,
  GetAdminBlogPostsUseCase,
  GetPublicBlogPostBySlugUseCase,
  GetPublicBlogPostsUseCase,
  PublishBlogPostUseCase,
  UnpublishBlogPostUseCase,
  UpdateBlogPostUseCase,
  UploadBlogImageUseCase,
} from './use-cases/blog/blog-post.use-cases'
import { AuthModule } from './auth/auth.module'
import { CreateAnnouncementUseCase } from './use-cases/notifications/create-announcement.use-case'
import { DeactivateAnnouncementsUseCase } from './use-cases/notifications/deactivate-announcements.use-case'
import {
  GetAdminAnnouncementsUseCase,
  SendNotificationUseCase,
  GetUserNotificationsUseCase,
  UpdateAnnouncementStateUseCase,
  MarkNotificationReadUseCase,
  MarkNotificationsByCategoryReadUseCase,
} from './use-cases/notifications/notification.use-cases'
import { RentReminderWorkflowUseCase } from './use-cases/notifications/rent-reminder-workflow.use-case'
import { VerifyPmEmailUseCase } from './use-cases/tenant-pm-connection/verify-pm.use-case'
import { ConfirmPmConnectionUseCase } from './use-cases/tenant-pm-connection/confirm-pm-connection.use-case'
import { InvitePmUseCase } from './use-cases/tenant-pm-connection/invite-pm.use-case'
import { SubmitUnitRequestUseCase } from './use-cases/tenant-pm-connection/submit-unit-request.use-case'
import { DiscoverLinkedPropertiesUseCase } from './use-cases/tenant-pm-connection/discover-linked-properties.use-case'
import { SearchPmUseCase } from './use-cases/tenant-pm-connection/search-pm.use-case'
import { CodeAttemptRateLimiterService } from './use-cases/company-connection/code-attempt-rate-limiter.service'
import { CompanyConnectionCacheService } from './use-cases/company-connection/company-connection-cache.service'
import { ValidateCompanyCodeUseCase } from './use-cases/company-connection/validate-company-code.use-case'
import { ResolveCompanyLinkUseCase } from './use-cases/company-connection/resolve-company-link.use-case'
import { SearchConnectableCompaniesUseCase } from './use-cases/company-connection/search-connectable-companies.use-case'
import { CreateCompanyConnectionRequestUseCase } from './use-cases/company-connection/create-company-connection-request.use-case'
import { GetCompanyConnectionStatusUseCase } from './use-cases/company-connection/get-company-connection-status.use-case'
import { HandleGtCompanyEnabledUseCase } from './use-cases/company-connection/handle-gt-company-enabled.use-case'
import { HandleGtUnitApprovedUseCase } from './use-cases/company-connection/handle-gt-unit-approved.use-case'
import { HandleGtUnitRejectedUseCase } from './use-cases/company-connection/handle-gt-unit-rejected.use-case'
import { RejectExternalPropertyUseCase } from './use-cases/external/reject-external-property.use-case'
import { InitializeUserSequenceUseCase } from './use-cases/whatsapp-sequence/initialize-user-sequence.use-case'
import { SyncUserSequenceChannelUseCase } from './use-cases/sequence/sync-user-sequence-channel.use-case'
import { ProcessPendingSequencesUseCase } from './use-cases/whatsapp-sequence/process-pending-sequences.use-case'
import { RetrySequenceUseCase } from './use-cases/whatsapp-sequence/retry-sequence.use-case'
import { GetSequenceLogsUseCase } from './use-cases/whatsapp-sequence/get-sequence-logs.use-case'
import { InitializeEmailSequenceUseCase } from './use-cases/email-sequence/initialize-email-sequence.use-case'
import { ProcessPendingEmailSequencesUseCase } from './use-cases/email-sequence/process-pending-email-sequences.use-case'
import { QueueDailySequencesUseCase } from './use-cases/sequence/queue-daily-sequences.use-case'
import { GetQueuedSequencesUseCase } from './use-cases/sequence/get-queued-sequences.use-case'
import { TriggerSequencesUseCase } from './use-cases/sequence/trigger-sequences.use-case'
import { RetryEmailSequenceUseCase } from './use-cases/email-sequence/retry-email-sequence.use-case'
import { GetEmailSequenceLogsUseCase } from './use-cases/email-sequence/get-email-sequence-logs.use-case'
import { PreviewWhatsappSequenceUseCase } from './use-cases/whatsapp-sequence/preview-whatsapp-sequence.use-case'
import { PreviewEmailSequenceUseCase } from './use-cases/email-sequence/preview-email-sequence.use-case'
import {
  CreateRelayImportJobUseCase,
  GetPmImportJobsUseCase,
  AdminListImportJobsUseCase,
  AdminAssignImportJobUseCase,
  AdminStageImportDataUseCase,
  AdminLogDocumentDownloadUseCase,
  GetRelayDocumentUploadUrlUseCase,
  UploadRelayDocumentUseCase,
  UpdateStagedDataUseCase,
  CompleteImportJobUseCase,
  CancelBulkImportJobUseCase,
} from './use-cases/pm/bulk-import.use-cases'

import {
  GetPmEmailSettingsUseCase,
  SavePmEmailConfigUseCase,
  UploadPmEmailLogoUseCase,
  CreatePmEmailDomainUseCase,
  VerifyPmEmailDomainUseCase,
  SendPmTestEmailUseCase,
  VerifyPmOffice365ConfigUseCase,
  VerifyPmGmailConfigUseCase,
  VerifyPmOauthConfigUseCase,
} from './pm/use-cases/email-settings'

import {
  GetDocumentPdfUseCase,
  GetSignatureImageUseCase,
  GetPublicAssetUseCase,
  GetRelayDocumentUseCase,
} from './public/use-cases/documents'

// Payments
import {
  SaveLandlordUseCase,
  GetSavedLandlordsUseCase,
  RecordTransactionUseCase,
  GetBanksUseCase,
  VerifyAccountUseCase,
  GetTransactionUseCase,
  GetUserTransactionsUseCase,
  GenerateReceiptPdfUseCase,
  GetPendingPaymentsUseCase,
  ResolveSubaccountUseCase,
  GetPropertyBalanceUseCase,
  CreateManualPaymentRequestUseCase,
  CancelManualPaymentRequestUseCase,
  InitializePaymentUseCase,
  ProcessPaymentWebhookUseCase,
  ResolveDedicatedAccountUseCase,
  SwitchDedicatedAccountUseCase,
  SimulateTransferUseCase,
  GetLandlordPayoutsUseCase,
  GetPayoutBreakdownUseCase,
  GetPmPayoutsUseCase,
  GetBankDetailsUseCase,
  SaveBankDetailsUseCase,
  GetPmUnresolvedTransactionsUseCase,
} from './use-cases/payments/payment.use-cases'
import {
  GetBenefitsStatusUseCase,
  InitializeBenefitsPaymentUseCase,
  ActivateBenefitsSubscriptionUseCase,
  ConfirmBenefitsPaymentUseCase,
} from './use-cases/payments/benefits-subscription.use-cases'
import {
  GetUserInsuranceEnrolmentsUseCase,
  InitializeInsuranceEnrolmentUseCase,
  ConfirmInsuranceEnrolmentUseCase,
} from './use-cases/payments/insurance-enrolment.use-cases'
import { VerifyGatewayTransactionUseCase } from './use-cases/payments/verify-transaction.use-case'
import { DistributePaymentAllocationsUseCase } from './use-cases/payments/distribute-allocations.use-case'
import { SyncPmPaymentStatusUseCase } from './use-cases/payments/sync-pm-status.use-case'
import { SettlePropertyBalanceUseCase } from './use-cases/payments/settle-property.use-case'
import { HandlePaymentOverpaymentUseCase } from './use-cases/payments/handle-overpayment.use-case'
import { GetRentDepositSummaryUseCase } from './use-cases/payments/get-rent-deposit-summary.use-case'
import { ApplyRentDepositToPaymentRequestUseCase } from './use-cases/payments/apply-rent-deposit-to-payment-request.use-case'
import { CreditRentDepositUseCase, RecordRentDepositUseCase } from './use-cases/payments/credit-rent-deposit.use-case'
import { GenerateRentDepositReceiptPdfUseCase } from './use-cases/payments/generate-rent-deposit-receipt-pdf.use-case'
import { ProcessHourlySettlementsUseCase } from './use-cases/payments/settlement-cron.use-case'
import { ApprovePaystackTransferUseCase } from './use-cases/payments/approve-paystack-transfer.use-case'
import {
  AddManualAccountUseCase,
  UploadProofOfPaymentUseCase,
  ReviewManualPaymentUseCase,
  GetPaymentProofUploadUrlUseCase,
  GetPaymentProofUseCase,
  DeletePaymentProofUseCase,
} from './use-cases/payments/manual-payment.use-cases'
import { GetPendingManualPaymentsUseCase } from './use-cases/payments/get-pending-manual-payments.use-case'
import { GetPlatformPaymentProofFileUseCase } from './use-cases/payments/get-platform-payment-proof-file.use-case'
import { SendRentReceiptEmailUseCase } from './use-cases/payments/send-rent-receipt-email.use-case'
import {
  ApplyDailySavingsInterestUseCase,
  CreateSavingsGoalUseCase,
  CreditWalletUseCase,
  DebitWalletUseCase,
  EnableSavingsWalletForUserUseCase,
  FundWalletUseCase,
  GetSavingsGoalsUseCase,
  GetWalletUseCase,
  SetDailySavingsInterestUseCase,
  UpdateSavingsGoalUseCase,
} from './use-cases/payments/wallet.use-cases'

import { UploadContractUseCase } from './use-cases/contracts/upload-contract.use-case'
import { GetContractUploadUrlUseCase } from './use-cases/contracts/get-contract-upload-url.use-case'
import { GetContractsUseCase } from './use-cases/contracts/get-contracts.use-case'
import { DeleteContractUseCase } from './use-cases/contracts/delete-contract.use-case'
import { DownloadContractUseCase } from './use-cases/contracts/download-contract.use-case'
import { ProxyTenantAppReadUseCase } from './use-cases/tenant-app/proxy-tenant-app-read.use-case'
import { GoodTenantTenantAppClient } from '../shared/infrastructure/goodtenant/goodtenant-tenant-app.client'
import { GoodTenantAllianceClient } from '../shared/infrastructure/goodtenant/goodtenant-alliance.client'

import { CreateSupportTicketUseCase } from './use-cases/support/create-support-ticket.use-case'
import { GetUserTicketsUseCase } from './use-cases/support/get-user-tickets.use-case'
import { GetAllTicketsUseCase } from './use-cases/support/get-all-tickets.use-case'
import { ResolveTicketUseCase } from './use-cases/support/resolve-ticket.use-case'
import {
  RegisterDeviceTokenUseCase,
  UnregisterDeviceTokenUseCase,
  SendPushToUserUseCase,
} from './use-cases/push/push.use-cases'
import { PushNotificationService } from '../shared/infrastructure/common/push-notification.service'
import { PmPaymentNotificationHandler } from './events/handlers/pm-payment-notification.handler'
import { UnderpaymentNotificationHandler } from './events/handlers/underpayment-notification.handler'
import { TenantSyncHandler } from './events/handlers/tenant-sync.handler'
import { PrismaDeviceTokenRepository } from '../shared/infrastructure/prisma/repositories/prisma-device-token.repository'
import { NotificationService } from '../shared/infrastructure/common/notification.service'
import { GoogleAnalyticsService } from '../shared/infrastructure/common/google-analytics.service'

import { VerifyKycUseCase } from './use-cases/user/verify-kyc.use-case'
import { SimulateRentSavingsUseCase } from './use-cases/rent-savings/simulate-rent-savings.use-case'
import { CreateRentVaultUseCase } from './use-cases/rent-savings/create-rent-vault.use-case'
import { GetMyRentVaultUseCase } from './use-cases/rent-savings/get-my-rent-vault.use-case'
import { ProcessPaystackSavingsWebhookUseCase } from './use-cases/rent-savings/process-paystack-savings-webhook.use-case'
import { ProcessArmWebhookUseCase } from './use-cases/rent-savings/process-arm-webhook.use-case'
import { SimulateVaultDepositUseCase } from './use-cases/rent-savings/simulate-vault-deposit.use-case'
import { DisburseEmergencyAdvanceUseCase } from './use-cases/rent-savings/disburse-emergency-advance.use-case'
import { ExecuteLandlordSettlementUseCase } from './use-cases/rent-savings/execute-landlord-settlement.use-case'
import { BreakoutRentVaultUseCase } from './use-cases/rent-savings/breakout-rent-vault.use-case'
import { PreviewBreakoutRentVaultUseCase } from './use-cases/rent-savings/preview-breakout-rent-vault.use-case'
import { WithdrawMaturedRentVaultUseCase } from './use-cases/rent-savings/withdraw-matured-rent-vault.use-case'
import { OnboardSavingsInvestorUseCase } from './use-cases/rent-savings/onboard-savings-investor.use-case'
import { VerifyRentVaultFundingUseCase } from './use-cases/rent-savings/verify-rent-vault-funding.use-case'
import { UploadSavingsKycDocumentUseCase } from './use-cases/rent-savings/upload-savings-kyc-document.use-case'
import { RecordSavingsConsentUseCase } from './use-cases/rent-savings/record-savings-consent.use-case'
import {
  GetSavingsConsentDocumentUseCase,
  GetSavingsKycDocumentUseCase,
} from './use-cases/rent-savings/get-savings-consent-document.use-case'
import { GetSavingsInterestStatusUseCase } from './use-cases/rent-savings/get-savings-interest-status.use-case'
import { IndicateSavingsInterestUseCase } from './use-cases/rent-savings/indicate-savings-interest.use-case'
import { ApplyReservedSavingsCashbackUseCase } from './use-cases/rent-savings/apply-reserved-savings-cashback.use-case'
import { SavingsConsentPdfService } from '../shared/infrastructure/common/rent-savings/savings-consent-pdf.service'

import { TogglePmAllianceEnablementUseCase } from './alliance/use-cases/toggle-pm-alliance-enablement.use-case'
import { CreateAllianceQualificationUseCase } from './alliance/use-cases/create-alliance-qualification.use-case'
import { ListAllianceQualificationsUseCase } from './alliance/use-cases/list-alliance-qualifications.use-case'
import { UpdateAllianceQualificationUseCase } from './alliance/use-cases/update-alliance-qualification.use-case'
import { DeactivateAllianceQualificationUseCase } from './alliance/use-cases/deactivate-alliance-qualification.use-case'
import { AssignPmQualificationUseCase } from './alliance/use-cases/assign-pm-qualification.use-case'
import { RemovePmQualificationUseCase } from './alliance/use-cases/remove-pm-qualification.use-case'
import { GetPmAssignedQualificationsUseCase } from './alliance/use-cases/get-pm-assigned-qualifications.use-case'
import { GetPmAllianceProfileUseCase } from './alliance/use-cases/get-pm-alliance-profile.use-case'
import { UpdatePmAllianceProfileUseCase } from './alliance/use-cases/update-pm-alliance-profile.use-case'
import { SelectAllianceWorkspaceModeUseCase } from './alliance/use-cases/select-alliance-workspace-mode.use-case'
import { AllianceNotificationService } from './alliance/services/alliance-notification.service'
import { CreateAllianceListingUseCase } from './alliance/use-cases/create-alliance-listing.use-case'
import { GetAllianceListingUseCase } from './alliance/use-cases/get-alliance-listing.use-case'
import { UpdateAllianceListingUseCase } from './alliance/use-cases/update-alliance-listing.use-case'
import { PublishAllianceListingUseCase } from './alliance/use-cases/publish-alliance-listing.use-case'
import { UnpublishAllianceListingUseCase } from './alliance/use-cases/unpublish-alliance-listing.use-case'
import { ArchiveAllianceListingUseCase } from './alliance/use-cases/archive-alliance-listing.use-case'
import { ListPmAllianceListingsUseCase } from './alliance/use-cases/list-pm-alliance-listings.use-case'
import { RequestAllianceMediaUploadUseCase } from './alliance/use-cases/request-alliance-media-upload.use-case'
import { ConfirmAllianceMediaUploadUseCase } from './alliance/use-cases/confirm-alliance-media-upload.use-case'
import { UploadAllianceListingMediaUseCase } from './alliance/use-cases/upload-alliance-listing-media.use-case'
import { ListAllianceListingMediaUseCase } from './alliance/use-cases/list-alliance-listing-media.use-case'
import { ReorderAllianceListingMediaUseCase } from './alliance/use-cases/reorder-alliance-listing-media.use-case'
import { DeleteAllianceListingMediaUseCase } from './alliance/use-cases/delete-alliance-listing-media.use-case'
import { DiscoverAllianceListingsUseCase } from './alliance/use-cases/discover-alliance-listings.use-case'
import { GetDiscoveredAllianceListingDetailUseCase } from './alliance/use-cases/get-discovered-alliance-listing-detail.use-case'
import { TrackAllianceListingUseCase } from './alliance/use-cases/track-alliance-listing.use-case'
import { UntrackAllianceListingUseCase } from './alliance/use-cases/untrack-alliance-listing.use-case'
import { CreateAllianceReferralUseCase } from './alliance/use-cases/create-alliance-referral.use-case'
import { ListPmAllianceReferralsUseCase } from './alliance/use-cases/list-pm-alliance-referrals.use-case'
import { GetAllianceReferralDetailUseCase } from './alliance/use-cases/get-alliance-referral-detail.use-case'
import { UpdateAllianceLeadStageUseCase } from './alliance/use-cases/update-alliance-lead-stage.use-case'
import { CloseAllianceReferralUseCase } from './alliance/use-cases/close-alliance-referral.use-case'
import { ConvertAllianceReferralUseCase } from './alliance/use-cases/convert-alliance-referral.use-case'
import { UploadAllianceReferralReceiptUseCase } from './alliance/use-cases/upload-alliance-referral-receipt.use-case'
import { QuickCloseAllianceListingUseCase } from './alliance/use-cases/quick-close-alliance-listing.use-case'
import { ListPmAllianceCommissionsUseCase } from './alliance/use-cases/list-pm-alliance-commissions.use-case'
import { GetAllianceCommissionDetailUseCase } from './alliance/use-cases/get-alliance-commission-detail.use-case'
import { SubmitAllianceRatingUseCase } from './alliance/use-cases/submit-alliance-rating.use-case'
import { GetSubjectRatingSummaryUseCase } from './alliance/use-cases/get-subject-rating-summary.use-case'
import { ListSubjectRatingsUseCase } from './alliance/use-cases/list-subject-ratings.use-case'
import { GetPublicAllianceListingsUseCase } from './alliance/use-cases/get-public-alliance-listings.use-case'
import { GetPublicAllianceListingDetailUseCase } from './alliance/use-cases/get-public-alliance-listing-detail.use-case'
import { ResolvePublicAllianceReferralUseCase } from './alliance/use-cases/resolve-public-alliance-referral.use-case'
import { SubmitAllianceInquiryUseCase } from './alliance/use-cases/submit-alliance-inquiry.use-case'
import { GetUserAllianceJourneysUseCase } from './alliance/use-cases/get-user-alliance-journeys.use-case'
import { WithdrawUserAllianceJourneyUseCase } from './alliance/use-cases/withdraw-user-alliance-journey.use-case'
import { AcceptUserAllianceJourneyUseCase } from './alliance/use-cases/accept-user-alliance-journey.use-case'
import { GetAllianceReferralVettingUseCase } from './alliance/use-cases/get-alliance-referral-vetting.use-case'
import { CreateAllianceDocumentTemplateUseCase } from './alliance/use-cases/create-alliance-document-template.use-case'
import { ListAllianceDocumentTemplatesUseCase } from './alliance/use-cases/list-alliance-document-templates.use-case'
import { UpdateAllianceDocumentTemplateUseCase } from './alliance/use-cases/update-alliance-document-template.use-case'
import { DeleteAllianceDocumentTemplateUseCase } from './alliance/use-cases/delete-alliance-document-template.use-case'
import { ListAllianceMediaLibraryUseCase } from './alliance/use-cases/list-alliance-media-library.use-case'
import { DeleteAllianceMediaAssetUseCase } from './alliance/use-cases/delete-alliance-media-asset.use-case'
import { CreateAllianceTotalPackageOfferUseCase } from './alliance/use-cases/create-alliance-total-package-offer.use-case'
import { ApproveAllianceOfferUseCase } from './alliance/use-cases/approve-alliance-offer.use-case'
import { GetGuestAllianceDealUseCase } from './alliance/use-cases/get-guest-alliance-deal.use-case'
import { SignGuestAllianceDealUseCase } from './alliance/use-cases/sign-guest-alliance-deal.use-case'
import { InitializeGuestAllianceDealPaymentUseCase } from './alliance/use-cases/initialize-guest-alliance-deal-payment.use-case'
import { PayGuestAllianceDealUseCase } from './alliance/use-cases/pay-guest-alliance-deal.use-case'
import { ClaimGuestAllianceAccountUseCase } from './alliance/use-cases/claim-guest-alliance-account.use-case'
import { GetUserAllianceOfferUseCase } from './alliance/use-cases/get-user-alliance-offer.use-case'
import { SignAllianceOfferUseCase } from './alliance/use-cases/sign-alliance-offer.use-case'
import { DeclineUserAllianceOfferUseCase } from './alliance/use-cases/decline-user-alliance-offer.use-case'
import { PayAllianceOfferUseCase } from './alliance/use-cases/pay-alliance-offer.use-case'
import { OnboardAllianceTenantToGtUseCase } from './alliance/use-cases/onboard-alliance-tenant-to-gt.use-case'
import { InitializeAllianceOfferPaymentUseCase } from './alliance/use-cases/initialize-alliance-offer-payment.use-case'
import { IssueUpwardPmAllianceSsoTokenUseCase } from './alliance/use-cases/issue-upward-pm-alliance-sso-token.use-case'
import { ExchangeAllianceSsoTokenUseCase } from './alliance/use-cases/exchange-alliance-sso-token.use-case'
import { RequestAllianceOtpUseCase } from './alliance/use-cases/request-alliance-otp.use-case'
import { VerifyAllianceOtpUseCase } from './alliance/use-cases/verify-alliance-otp.use-case'
import { SubmitAllianceVerificationUseCase } from './alliance/use-cases/submit-alliance-verification.use-case'
import { ListAllianceCompaniesUseCase } from './alliance/use-cases/list-alliance-companies.use-case'
import { ReviewAllianceCompanyMemberUseCase } from './alliance/use-cases/review-alliance-company-member.use-case'
import { PresignTempAllianceMediaUseCase } from './alliance/use-cases/presign-temp-alliance-media.use-case'
import { UploadTempAllianceMediaUseCase } from './alliance/use-cases/upload-temp-alliance-media.use-case'
import { BulkCreateAllianceListingsUseCase } from './alliance/use-cases/bulk-create-alliance-listings.use-case'
import { BulkAllianceListingsProcessor } from './alliance/use-cases/bulk-alliance-listings.processor'
import { GetBulkAllianceListingsJobUseCase } from './alliance/use-cases/get-bulk-alliance-listings-job.use-case'
import { GetAllianceComposerContextUseCase } from './alliance/use-cases/get-alliance-composer-context.use-case'
import { QuickCreateAlliancePropertyUseCase } from './alliance/use-cases/quick-create-alliance-property.use-case'
import { CreateAllianceSettlementAccountUseCase } from './alliance/use-cases/create-alliance-settlement-account.use-case'
import { CreateAllianceShareCollectionUseCase } from './alliance/use-cases/create-alliance-share-collection.use-case'
import { ListAllianceShareCollectionsUseCase } from './alliance/use-cases/list-alliance-share-collections.use-case'
import { ListReceivedAllianceShareCollectionsUseCase } from './alliance/use-cases/list-received-alliance-share-collections.use-case'
import { RevokeAllianceShareCollectionUseCase } from './alliance/use-cases/revoke-alliance-share-collection.use-case'
import { ListShareableAllianceListingsUseCase } from './alliance/use-cases/list-shareable-alliance-listings.use-case'
import { ResolveAllianceShareCollectionUseCase } from './alliance/use-cases/resolve-alliance-share-collection.use-case'
import { TrackAllianceShareEventUseCase } from './alliance/use-cases/track-alliance-share-event.use-case'
import { PresignAllianceVerificationDocUseCase } from './alliance/use-cases/presign-alliance-verification-doc.use-case'
import { UploadAllianceVerificationDocUseCase } from './alliance/use-cases/upload-alliance-verification-doc.use-case'
import { DeleteAllianceVerificationDocUseCase } from './alliance/use-cases/delete-alliance-verification-doc.use-case'
import { ListAdminAllianceVerificationsUseCase } from './alliance/use-cases/list-admin-alliance-verifications.use-case'
import { ListAdminAlliancePartnersUseCase } from './alliance/use-cases/list-admin-alliance-partners.use-case'
import {
  ListAdminAllianceCompaniesUseCase,
  CreateAdminAllianceCompanyUseCase,
  UpdateAdminAllianceCompanyUseCase,
} from './alliance/use-cases/admin-alliance-companies.use-cases'
import { ReviewAdminAllianceVerificationUseCase } from './alliance/use-cases/review-admin-alliance-verification.use-case'
import { GetPrincipalTeamOverviewUseCase } from './alliance/use-cases/get-principal-team-overview.use-case'
import { RequestJoinPrincipalUseCase } from './alliance/use-cases/request-join-principal.use-case'
import { ReviewSubAgentUseCase } from './alliance/use-cases/review-sub-agent.use-case'
import { ResolvePrincipalInviteUseCase } from './alliance/use-cases/resolve-principal-invite.use-case'
import { UpgradeAllianceAgentToPmUseCase } from './alliance/use-cases/upgrade-alliance-agent-to-pm.use-case'
import { PromoteAdminSubAgentUseCase } from './alliance/use-cases/promote-admin-sub-agent.use-case'
import { CompleteAllianceProfileUseCase } from './alliance/use-cases/complete-alliance-profile.use-case'

const UseCases: any[] = [
  VerifyKycUseCase,
  SimulateRentSavingsUseCase,
  CreateRentVaultUseCase,
  GetMyRentVaultUseCase,
  ProcessPaystackSavingsWebhookUseCase,
  ProcessArmWebhookUseCase,
  SimulateVaultDepositUseCase,
  DisburseEmergencyAdvanceUseCase,
  ExecuteLandlordSettlementUseCase,
  BreakoutRentVaultUseCase,
  PreviewBreakoutRentVaultUseCase,
  WithdrawMaturedRentVaultUseCase,
  OnboardSavingsInvestorUseCase,
  VerifyRentVaultFundingUseCase,
  UploadSavingsKycDocumentUseCase,
  RecordSavingsConsentUseCase,
  GetSavingsConsentDocumentUseCase,
  GetSavingsKycDocumentUseCase,
  GetSavingsInterestStatusUseCase,
  IndicateSavingsInterestUseCase,
  ApplyReservedSavingsCashbackUseCase,

  TogglePmAllianceEnablementUseCase,
  CreateAllianceQualificationUseCase,
  ListAllianceQualificationsUseCase,
  UpdateAllianceQualificationUseCase,
  DeactivateAllianceQualificationUseCase,
  AssignPmQualificationUseCase,
  RemovePmQualificationUseCase,
  GetPmAssignedQualificationsUseCase,
  GetPmAllianceProfileUseCase,
  UpdatePmAllianceProfileUseCase,
  SelectAllianceWorkspaceModeUseCase,
  AllianceNotificationService,
  CreateAllianceListingUseCase,
  GetAllianceListingUseCase,
  UpdateAllianceListingUseCase,
  PublishAllianceListingUseCase,
  UnpublishAllianceListingUseCase,
  ArchiveAllianceListingUseCase,
  ListPmAllianceListingsUseCase,
  RequestAllianceMediaUploadUseCase,
  ConfirmAllianceMediaUploadUseCase,
  UploadAllianceListingMediaUseCase,
  ListAllianceListingMediaUseCase,
  ReorderAllianceListingMediaUseCase,
  DeleteAllianceListingMediaUseCase,
  DiscoverAllianceListingsUseCase,
  GetDiscoveredAllianceListingDetailUseCase,
  TrackAllianceListingUseCase,
  UntrackAllianceListingUseCase,
  CreateAllianceReferralUseCase,
  ListPmAllianceReferralsUseCase,
  GetAllianceReferralDetailUseCase,
  UpdateAllianceLeadStageUseCase,
  CloseAllianceReferralUseCase,
  ConvertAllianceReferralUseCase,
  UploadAllianceReferralReceiptUseCase,
  QuickCloseAllianceListingUseCase,
  ListPmAllianceCommissionsUseCase,
  GetAllianceCommissionDetailUseCase,
  SubmitAllianceRatingUseCase,
  GetSubjectRatingSummaryUseCase,
  ListSubjectRatingsUseCase,
  GetPublicAllianceListingsUseCase,
  GetPublicAllianceListingDetailUseCase,
  ResolvePublicAllianceReferralUseCase,
  SubmitAllianceInquiryUseCase,
  GetUserAllianceJourneysUseCase,
  WithdrawUserAllianceJourneyUseCase,
  AcceptUserAllianceJourneyUseCase,
  GetAllianceReferralVettingUseCase,
  CreateAllianceDocumentTemplateUseCase,
  ListAllianceDocumentTemplatesUseCase,
  UpdateAllianceDocumentTemplateUseCase,
  DeleteAllianceDocumentTemplateUseCase,
  ListAllianceMediaLibraryUseCase,
  DeleteAllianceMediaAssetUseCase,
  CreateAllianceTotalPackageOfferUseCase,
  ApproveAllianceOfferUseCase,
  GetGuestAllianceDealUseCase,
  SignGuestAllianceDealUseCase,
  InitializeGuestAllianceDealPaymentUseCase,
  PayGuestAllianceDealUseCase,
  ClaimGuestAllianceAccountUseCase,
  GetUserAllianceOfferUseCase,
  SignAllianceOfferUseCase,
  DeclineUserAllianceOfferUseCase,
  PayAllianceOfferUseCase,
  OnboardAllianceTenantToGtUseCase,
  InitializeAllianceOfferPaymentUseCase,
  IssueUpwardPmAllianceSsoTokenUseCase,
  ExchangeAllianceSsoTokenUseCase,
  RequestAllianceOtpUseCase,
  VerifyAllianceOtpUseCase,
  SubmitAllianceVerificationUseCase,
  ListAllianceCompaniesUseCase,
  ReviewAllianceCompanyMemberUseCase,
  PresignTempAllianceMediaUseCase,
  UploadTempAllianceMediaUseCase,
  BulkCreateAllianceListingsUseCase,
  BulkAllianceListingsProcessor,
  GetBulkAllianceListingsJobUseCase,
  GetAllianceComposerContextUseCase,
  QuickCreateAlliancePropertyUseCase,
  CreateAllianceSettlementAccountUseCase,
  CreateAllianceShareCollectionUseCase,
  ListAllianceShareCollectionsUseCase,
  ListReceivedAllianceShareCollectionsUseCase,
  RevokeAllianceShareCollectionUseCase,
  ListShareableAllianceListingsUseCase,
  ResolveAllianceShareCollectionUseCase,
  TrackAllianceShareEventUseCase,
  PresignAllianceVerificationDocUseCase,
  UploadAllianceVerificationDocUseCase,
  DeleteAllianceVerificationDocUseCase,
  ListAdminAllianceVerificationsUseCase,
  ListAdminAlliancePartnersUseCase,
  ListAdminAllianceCompaniesUseCase,
  CreateAdminAllianceCompanyUseCase,
  UpdateAdminAllianceCompanyUseCase,
  ReviewAdminAllianceVerificationUseCase,
  GetPrincipalTeamOverviewUseCase,
  RequestJoinPrincipalUseCase,
  ReviewSubAgentUseCase,
  ResolvePrincipalInviteUseCase,
  UpgradeAllianceAgentToPmUseCase,
  PromoteAdminSubAgentUseCase,
  CompleteAllianceProfileUseCase,
  DeleteAdminUseCase,
  GetAdminsUseCase,
  CreateAdminUseCase,
  DemoteAdminUseCase,
  PromoteAdminUseCase,
  ChangeAdminRoleUseCase,
  ChangeAdminPasswordUseCase,
  SearchUsersUseCase,
  GetAdminUserDetailUseCase,
  GetTenantAdminNotesUseCase,
  CreateTenantAdminNoteUseCase,
  DeleteTenantAdminNoteUseCase,
  GetAdminRentHistoryRequestsUseCase,
  GetAdminPmDetailUseCase,
  GetAdminCompaniesUseCase,
  UpdateCompanyOnboardingConfigUseCase,
  ResetPendingConnectionUseCase,
  ResendPendingConnectionUseCase,
  GetAppActivityLogsUseCase,
  GetAppActivityStatsUseCase,
  GetRentalExperimentStatsUseCase,
  GetInternalAccountsUseCase,
  ToggleInternalAccountUseCase,
  SyncTenantUseCase,
  GetInvitationTrackerUseCase,
  UpdateAdminUserUseCase,
  UpdateAdminPmUseCase,
  UpdateAdminDetailsUseCase,
  GetEmailClickTrackingStatsUseCase,
  SendAdminNotificationUseCase,
  ManagePmSubscriptionUseCase,
  GetEligibleDeletionUsersUseCase,
  DeleteUserDataUseCase,
  NotifyEligibleDeletionAccountsUseCase,
  GetFeeOverridesUseCase,
  UpsertFeeOverrideUseCase,
  DeleteFeeOverrideUseCase,
  GetSettlementStatsUseCase,
  GetSettlementBatchesUseCase,
  GetFlaggedSettlementsUseCase,
  GetSettlementTransactionsUseCase,
  ResolveFlaggedSettlementUseCase,
  GetArmPortfolioStatsUseCase,
  GetArmCustomersUseCase,
  GetArmTransactionsUseCase,
  GetArmJobsUseCase,
  RetryArmJobUseCase,
  GetArmTransactionLiveStatusUseCase,
  GetAdminArmCustomerDocumentUseCase,
  GetAdminSavingsLedgerUseCase,
  SimulateDailyNavAccrualUseCase,
  GetAdminInsuranceLedgerUseCase,
  GetSavingsCashbackOverviewUseCase,
  UpsertSavingsCashbackCampaignUseCase,
  CreditSavingsCashbackUseCase,
  SearchFeeTargetsUseCase,
  GetAreaPriceGuideUseCase,
  GetAreaPriceGuideStatesUseCase,
  CreateAreaPriceGuideUseCase,
  UpdateAreaPriceGuideUseCase,
  DeleteAreaPriceGuideUseCase,
  BulkUpsertAreaPriceGuideUseCase,
  JoinWaitlistUseCase,
  GetWaitlistUseCase,
  UpdateWaitlistUserUseCase,
  DeleteWaitlistUserUseCase,
  BulkDeleteWaitlistUsersUseCase,
  GetWaitlistFilterOptionsUseCase,
  GetWaitlistCountUseCase,
  GetWaitlistByEmailUseCase,
  UnsubscribeWaitlistUseCase,
  GetSessionsUseCase,
  CreateSessionUseCase,
  UpdateSessionUseCase,
  DeleteSessionUseCase,
  MarkAttendanceUseCase,
  ChangeUserSessionUseCase,
  GetWaitlistAnalyticsUseCase,
  GetPerformanceMetricsUseCase,
  GetRevenueMetricsUseCase,
  GetWaitlistMetricsUseCase,
  GetSignedUpMetricsUseCase,
  GetInvitedMetricsUseCase,
  GetPmMetricsUseCase,
  GetDropOffAnalysisUseCase,
  GetAbStatsUseCase,
  SendDailyReportUseCase,
  TrackInteractionUseCase,
  IngestSessionEventsUseCase,
  EndSessionUseCase,
  GetSessionFunnelsUseCase,
  GetSessionExplorerUseCase,
  GetUniqueUserSessionsUseCase,
  SendBulkEmailUseCase,
  ResendConfirmationEmailUseCase,
  GetEmailLogsUseCase,
  ResolveEmailClickUseCase,
  TrackEmailOpenUseCase,
  GetSystemEmailUseCase,
  UpsertSystemEmailUseCase,
  SendTestEmailsUseCase,
  RetryEmailUseCase,
  EmailBatchRetryManager,
  RetryBatchEmailsUseCase,
  BulkEmailWorkerService,
  BulkEmailProcessor,
  GetBulkEmailCampaignsUseCase,
  GetBulkEmailCampaignDetailUseCase,
  RetryBulkEmailCampaignFailedUseCase,
  ControlBulkEmailCampaignUseCase,
  PruneCommunicationLogsUseCase,
  GetEmailRecipientsDirectoryUseCase,
  GetErrorLogsUseCase,
  ResolveErrorUseCase,
  ClearErrorLogsUseCase,
  SubmitDemoRequestUseCase,
  GetDemoRequestsUseCase,
  UpdateDemoRequestStatusUseCase,
  GetAdminHomeRequestsUseCase,
  UpdateAdminHomeRequestStatusUseCase,
  CreateFairnessStoryUseCase,
  GetFairnessStoriesUseCase,
  DeleteFairnessStoryUseCase,
  GetStoryUploadUrlsUseCase,
  GetCampaignsUseCase,
  GetCampaignByWeekUseCase,
  UpsertCampaignUseCase,
  DeleteCampaignUseCase,
  ToggleCampaignUseCase,
  PreviewCampaignAudienceUseCase,
  RunTuesdayCampaignUseCase,
  GetAdminLogsUseCase,
  LogAdminActionUseCase,
  GetWebhookLogsUseCase,
  GetAdminLoginSessionsUseCase,
  GetPmVerificationsUseCase,
  ApprovePmVerificationUseCase,
  RejectPmVerificationUseCase,
  GetDevEmailsAdminUseCase,
  GetDevEmailDetailsAdminUseCase,
  ClearDevEmailsAdminUseCase,
  RetryWebhookUseCase,
  GetCountriesUseCase,
  GetCitiesUseCase,
  GetStatesUseCase,
  CompleteUserProfileUseCase,
  GetPublicProfileUseCase,
  CalculateRentScoreUseCase,
  GetAvatarUploadUrlUseCase,
  IngestPastRecordsUseCase,
  RequestCredibilityRecordsUseCase,
  GetCredibilityRequestsUseCase,
  VerifyBvnUseCase,
  SaveLandlordUseCase,
  GetSavedLandlordsUseCase,
  RecordTransactionUseCase,
  GetBanksUseCase,
  VerifyAccountUseCase,
  GetTransactionUseCase,
  GetUserTransactionsUseCase,
  GenerateKYCReportPdfUseCase,
  GenerateReceiptPdfUseCase,
  CheckSlugAvailabilityUseCase,
  AcceptTermsUseCase,
  AcceptPmTermsUseCase,
  MarkNotificationReadUseCase,

  GetDocumentSignatureContextUseCase,
  UploadPmSignatureUseCase,
  GetPmSignaturesUseCase,
  SavePmSignatureUseCase,
  SetDefaultPmSignatureUseCase,
  DeletePmSignatureUseCase,
  GetDocumentLetterheadContextUseCase,
  GetPmLetterheadsUseCase,
  SavePmLetterheadUseCase,
  SetDefaultPmLetterheadUseCase,
  UpdatePmLetterheadUseCase,
  DeletePmLetterheadUseCase,
  SubmitPmVerificationUseCase,
  GetPmVerificationStatusUseCase,
  GetElevatedLandlordPmUseCase,

  CreateAnnouncementUseCase,
  GetAdminAnnouncementsUseCase,
  SendNotificationUseCase,
  GetUserNotificationsUseCase,
  UpdateAnnouncementStateUseCase,
  MarkNotificationReadUseCase,
  MarkNotificationsByCategoryReadUseCase,
  SingleInviteUseCase,
  CreatePlatformUseCase,
  CreateExternalPaymentRequestUseCase,
  GetPublicPaymentDetailsUseCase,
  ConfirmExternalPaymentUseCase,
  ResolveExternalPendingRefundUseCase,
  AddPropertyUseCase,
  IdentifyExternalPropertyUseCase,
  RenewPropertyUseCase,
  CancelExternalPaymentRequestUseCase,
  UpdateExternalPaymentRequestUseCase,
  IngestExternalRentHistoryUseCase,
  VerifyAndAssignExternalPropertyUseCase,
  ProcessScheduledExternalPaymentRequestsUseCase,
  GetCredibilityRequestDetailsUseCase,
  FulfillCredibilityRequestUseCase,
  GetPendingPaymentsUseCase,
  ResolveSubaccountUseCase,
  GetPropertyBalanceUseCase,
  RentReminderWorkflowUseCase,
  DeactivateAnnouncementsUseCase,
  InitializePaymentUseCase,
  ProcessPaymentWebhookUseCase,
  ResolveDedicatedAccountUseCase,
  SwitchDedicatedAccountUseCase,
  SimulateTransferUseCase,
  GetPayoutBreakdownUseCase,
  GetPmPayoutsUseCase,
  GetPmUnresolvedTransactionsUseCase,
  ResolvePendingRefundUseCase,
  GetBankDetailsUseCase,
  SaveBankDetailsUseCase,
  GetBenefitsStatusUseCase,
  InitializeBenefitsPaymentUseCase,
  ActivateBenefitsSubscriptionUseCase,
  ConfirmBenefitsPaymentUseCase,
  GetUserInsuranceEnrolmentsUseCase,
  InitializeInsuranceEnrolmentUseCase,
  ConfirmInsuranceEnrolmentUseCase,

  UploadContractUseCase,
  GetContractUploadUrlUseCase,
  GetContractsUseCase,
  DeleteContractUseCase,
  DownloadContractUseCase,
  ProxyTenantAppReadUseCase,

  CreateSupportTicketUseCase,
  GetUserTicketsUseCase,
  GetAllTicketsUseCase,
  ResolveTicketUseCase,

  RegisterDeviceTokenUseCase,
  UnregisterDeviceTokenUseCase,
  SendPushToUserUseCase,
  UpdatePmProfileUseCase,
  UpdatePmBankInfoUseCase,
  ChangePmPasswordUseCase,
  GetPmAvatarUploadUrlUseCase,
  UploadPmAvatarUseCase,
  GetPmLetterheadUploadUrlUseCase,
  UploadPmLetterheadUseCase,
  CreatePropertyUseCase,
  UpdatePropertyUseCase,
  DeletePropertyUseCase,
  GetPmPropertiesUseCase,
  GetPmDashboardSummaryUseCase,
  GetPmPropertyUseCase,
  BulkCreateUnitsUseCase,
  GetPmUnitsUseCase,
  GetUnitUseCase,
  UpdateUnitUseCase,
  DeleteUnitUseCase,
  GetUnitPaymentsUseCase,
  AddUnitPaymentUseCase,
  UploadPaymentReceiptUseCase,
  GetPaymentReceiptFileUseCase,
  GetPropertyImageUploadUrlUseCase,
  UploadPropertyImageUseCase,
  GetPmTenantsUseCase,
  InviteTenantUseCase,
  CreateTenantUseCase,
  LookupUserUseCase,
  GetTenantUseCase,
  AssignTenantToUnitUseCase,
  UpdateTenantUseCase,
  SyncUnitToUpwardUseCase,
  CreatePmPaymentRequestUseCase,
  GeneratePmDvaUseCase,
  PmTenancyAssignedListener,
  GetPmPaymentRequestsUseCase,
  GetPmPaymentRequestUseCase,
  ResendPmPaymentRequestUseCase,
  UpdatePmPaymentRequestUseCase,
  CancelPmPaymentRequestUseCase,
  ProcessScheduledPmPaymentRequestsUseCase,
  GetOrCreateSubscriptionUseCase,
  GetOrCreateWalletUseCase,
  GetPmDvaUseCase,
  SelectSubscriptionTierUseCase,
  TopUpWalletUseCase,
  GetWalletTransactionsUseCase,
  GetPmDocumentsUseCase,
  GetTenantUploadedDocumentsUseCase,
  SaveDocumentTemplateUseCase,
  SendDocumentUseCase,
  SendBulkDocumentUseCase,
  GenerateDocumentPdfUseCase,
  SendToTenantVaultUseCase,
  GetPendingCredibilityRequestsUseCase,
  BulkCreateTenantRecordsUseCase,
  BulkInviteTenantsUseCase,
  GetPendingJoinRequestsUseCase,
  DismissJoinRequestUseCase,
  ResolveDuplicateJoinRequestUseCase,
  BulkFullImportUseCase,
  SendLandlordReportUseCase,
  GetLandlordReportsUseCase,
  GetLandlordReportUseCase,
  PmBulkRentReminderUseCase,
  UpdateRentPaymentUseCase,
  DeleteRentPaymentUseCase,
  GetSettlementAccountsUseCase,
  CreateSettlementAccountUseCase,
  UpdateSettlementAccountUseCase,
  SetDefaultSettlementAccountUseCase,
  DeleteSettlementAccountUseCase,
  LinkPropertiesToSettlementAccountUseCase,
  ConfigurePropertySettlementSplitUseCase,
  GetPropertySettlementSplitUseCase,
  GetSplitProfilesUseCase,
  CreateSplitProfileUseCase,
  UpdateSplitProfileUseCase,
  DeleteSplitProfileUseCase,
  AttachSplitProfileUseCase,
  AssignPropertyRoutingUseCase,
  CreateManualPaymentRequestUseCase,
  CancelManualPaymentRequestUseCase,
  RequestDataDeletionUseCase,
  DeleteUserAccountUseCase,
  RequestDeleteAccountOtpUseCase,
  SubmitFeedbackUseCase,
  GetFeedbackAdminUseCase,
  GetFeedbackStatsAdminUseCase,
  SubmitHomeRequestUseCase,
  BudgetGuidanceUseCase,
  SendHomeRequestDigestUseCase,
  SendPmDailyBriefingUseCase,
  ListPmHomeRequestsUseCase,
  GetPmHomeRequestUseCase,
  RevealPmHomeRequestContactUseCase,
  InviteTeamMemberUseCase,
  ResendTeamInviteUseCase,
  GetApprovalRequestsUseCase,
  ResolveApprovalRequestUseCase,
  GetTeamMembersUseCase,
  UpdateTeamMemberPermissionsUseCase,
  RevokeTeamMemberUseCase,
  GetTeamActivityDashboardUseCase,
  GetCollaboratorActivitiesUseCase,
  TransferTeamPropertiesUseCase,
  BulkAddRentHistoryUseCase,
  MarkCredibilityRequestDoneUseCase,
  GetLandlordPortfolioUseCase,
  LandlordChangePasswordUseCase,
  GetPmLandlordsUseCase,
  CreatePmLandlordUseCase,
  GetLandlordPropertyDetailsUseCase,
  LandlordService,
  ActivityLogService,
  UnifiedReminderService,
  VerifyGatewayTransactionUseCase,
  DistributePaymentAllocationsUseCase,
  SyncPmPaymentStatusUseCase,
  SettlePropertyBalanceUseCase,
  HandlePaymentOverpaymentUseCase,
  GetRentDepositSummaryUseCase,
  ApplyRentDepositToPaymentRequestUseCase,
  CreditRentDepositUseCase,
  RecordRentDepositUseCase,
  GenerateRentDepositReceiptPdfUseCase,
  ProcessHourlySettlementsUseCase,
  ApprovePaystackTransferUseCase,
  AddManualAccountUseCase,
  UploadProofOfPaymentUseCase,
  ReviewManualPaymentUseCase,
  GetPaymentProofUploadUrlUseCase,
  GetPaymentProofUseCase,
  DeletePaymentProofUseCase,
  GetPendingManualPaymentsUseCase,
  GetPlatformPaymentProofFileUseCase,
  SendRentReceiptEmailUseCase,
  GetWalletUseCase,
  CreditWalletUseCase,
  DebitWalletUseCase,
  FundWalletUseCase,
  GetSavingsGoalsUseCase,
  CreateSavingsGoalUseCase,
  UpdateSavingsGoalUseCase,
  EnableSavingsWalletForUserUseCase,
  SetDailySavingsInterestUseCase,
  ApplyDailySavingsInterestUseCase,
  ResolvePendingRefundUseCase,
  GetPmUnresolvedTransactionsUseCase,
  RejectCredibilityRequestUseCase,
  VerifyPmEmailUseCase,
  ConfirmPmConnectionUseCase,
  InvitePmUseCase,
  SubmitUnitRequestUseCase,
  DiscoverLinkedPropertiesUseCase,
  SearchPmUseCase,
  CodeAttemptRateLimiterService,
  CompanyConnectionCacheService,
  ValidateCompanyCodeUseCase,
  ResolveCompanyLinkUseCase,
  SearchConnectableCompaniesUseCase,
  CreateCompanyConnectionRequestUseCase,
  GetCompanyConnectionStatusUseCase,
  HandleGtCompanyEnabledUseCase,
  HandleGtUnitApprovedUseCase,
  HandleGtUnitRejectedUseCase,
  RejectExternalPropertyUseCase,
  GetPmNotificationsUseCase,
  MarkPmNotificationReadUseCase,
  MarkAllPmNotificationsReadUseCase,
  GetUnreadPmPopupsUseCase,
  GetAdminBlogPostsUseCase,
  GetPublicBlogPostsUseCase,
  GetPublicBlogPostBySlugUseCase,
  CreateBlogPostUseCase,
  UpdateBlogPostUseCase,
  PublishBlogPostUseCase,
  UnpublishBlogPostUseCase,
  DeleteBlogPostUseCase,
  UploadBlogImageUseCase,
  InitializeUserSequenceUseCase,
  SyncUserSequenceChannelUseCase,
  ProcessPendingSequencesUseCase,
  RetrySequenceUseCase,
  GetSequenceLogsUseCase,
  SubmitStudentEarlyAccessUseCase,
  SubmitLandlordEarlyAccessUseCase,
  GetEarlyAccessStatsUseCase,
  GetEarlyAccessEntriesUseCase,
  DeleteEarlyAccessEntryUseCase,
  SubmitUniversityApplicationUseCase,
  SubmitUniversityApplicationVideoUseCase,
  PayUniversityApplicationBalanceUseCase,
  SubmitUniversityReferralsUseCase,
  GetUniversityReferralStatsUseCase,
  GetUniversityReferralsAdminUseCase,
  UpdateUniversityReferralAdminUseCase,
  DeleteUniversityReferralAdminUseCase,
  SubmitUniversityHireRequestUseCase,
  GetUniversityHireRequestsAdminUseCase,
  UpdateUniversityHireRequestAdminUseCase,
  DeleteUniversityHireRequestAdminUseCase,
  SendUniversityApplicationDailyDigestUseCase,
  GetUniversityApplicationStatsUseCase,
  GetUniversityApplicationsUseCase,
  UpdateUniversityApplicationStatusUseCase,
  DeleteUniversityApplicationUseCase,
  TrackUniversityVisitUseCase,
  GetUniversityTrafficSourcesAdminUseCase,
  GetUniversityTrafficStatsAdminUseCase,
  GetUniversitySourceVisitsAdminUseCase,
  CreateUniversityTrafficSourceUseCase,
  UpdateUniversityTrafficSourceUseCase,
  DeleteUniversityTrafficSourceUseCase,
  InitializeEmailSequenceUseCase,
  ProcessPendingEmailSequencesUseCase,
  QueueDailySequencesUseCase,
  GetQueuedSequencesUseCase,
  TriggerSequencesUseCase,
  RetryEmailSequenceUseCase,
  GetEmailSequenceLogsUseCase,
  PreviewWhatsappSequenceUseCase,
  PreviewEmailSequenceUseCase,
  CreateRelayImportJobUseCase,
  GetPmImportJobsUseCase,
  AdminListImportJobsUseCase,
  AdminAssignImportJobUseCase,
  AdminStageImportDataUseCase,
  AdminLogDocumentDownloadUseCase,
  GetRelayDocumentUploadUrlUseCase,
  UploadRelayDocumentUseCase,
  UpdateStagedDataUseCase,
  CompleteImportJobUseCase,
  CancelBulkImportJobUseCase,
  GetPmEmailSettingsUseCase,
  SavePmEmailConfigUseCase,
  GetPmReceiptSettingsUseCase,
  UpdatePmReceiptSettingsUseCase,
  PreviewPmReceiptUseCase,
  UploadPmReceiptLogoUseCase,
  UploadPmEmailLogoUseCase,
  CreatePmEmailDomainUseCase,
  VerifyPmEmailDomainUseCase,
  SendPmTestEmailUseCase,
  VerifyPmOffice365ConfigUseCase,
  VerifyPmGmailConfigUseCase,
  VerifyPmOauthConfigUseCase,
  GetDocumentPdfUseCase,
  GetSignatureImageUseCase,
  GetPublicAssetUseCase,
  GetRelayDocumentUseCase,
  GetInviteDataUseCase,
  RequestInviteOTPUseCase,
  AcceptInviteUseCase,

  // Goal & Commerce Domain
  GetGoalCategoriesUseCase,
  GetGoalsUseCase,
  GetGoalDetailUseCase,
  GetUserGoalsUseCase,
  SetUserGoalsUseCase,
  UpdateUserGoalUseCase,
  RemoveUserGoalUseCase,
  CreateCustomGoalUseCase,
  ToggleGoalActionUseCase,
  SubmitGoalQuestionnaireUseCase,
  GetOfferingsUseCase,
  GetOfferingDetailUseCase,
  AdminManageCategoriesUseCase,
  AdminManageGoalsUseCase,
  AdminManageActionTemplatesUseCase,
  AdminManageCollectionsUseCase,
  AdminManageOfferingsUseCase,
  AdminManageVendorsUseCase,
  AdminGetGoalsOverviewUseCase,

  // Commerce Use Cases
  PreviewCommerceOrderUseCase,
  CreateCommerceOrderUseCase,
  GetMarketListUseCase,
  AddToMarketListUseCase,
  UpdateMarketListItemUseCase,
  UpdateMarketListScheduleUseCase,
  RemoveMarketListItemUseCase,
  ClearMarketListUseCase,
  CheckoutMarketListUseCase,
  AdminGetMarketListInsightsUseCase,
  GetCommerceWalletUseCase,
  InitializeCommerceWalletFundingUseCase,
  VerifyCommerceWalletFundingUseCase,
  PayCommerceOrderWithWalletUseCase,
  AdminResolveEscrowItemUseCase,
  GetTenantOrdersUseCase,
  GetTenantOrderDetailUseCase,
  CancelExpiredCommerceOrdersUseCase,
  InitializeCommercePaymentUseCase,
  VerifyCommercePaymentUseCase,
  ConfirmCommercePaymentUseCase,
  AdminGetCommerceOrdersUseCase,
  AdminGetCommerceOrderDetailUseCase,
  AdminCancelCommerceOrderUseCase,
  AdminSetServiceQuoteUseCase,
  CreateServiceQuoteOrderUseCase,
  PostCommerceOrderMessageUseCase,
  DeclineServiceQuoteUseCase,
  DeleteAbandonedCommerceOrderUseCase,
  AdminUpdateSubOrderFulfilmentUseCase,
  TenantConfirmSubOrderReceiptUseCase,
  GetCommerceReceiptPdfUseCase,
  SendCommerceReceiptEmailUseCase,
  SendCommerceThankYouEmailUseCase,
  CreateCommerceDisputeUseCase,
  CreateCommerceInquiryUseCase,
  AdminResolveCommerceDisputeUseCase,
  AdminGetCommerceDisputesUseCase,
  GetDeliveryZonesUseCase,
  AdminCreateDeliveryZoneUseCase,
  AdminUpdateDeliveryZoneUseCase,
  AdminToggleDeliveryZoneUseCase,
  AdminDeleteDeliveryZoneUseCase,

  // Voucher & Gaming Reward Use Cases
  CreditSignupVoucherUseCase,
  AdminGrantVoucherUseCase,
  AdminReverseVoucherUseCase,
  AwardFirstTopupVoucherPackUseCase,
  GetUserVoucherSummaryUseCase,
]

// AI Document ingestion imports
import { DOCUMENT_AI_PROVIDER } from '../domains/pm/ai-document/ai-document.interface'
import { GeminiDocumentAiProvider } from '../shared/infrastructure/ai/gemini-document-ai.provider'
import { LocalModelAiProvider } from '../shared/infrastructure/ai/local-model-ai.provider'
import { DocumentPreProcessorEngine } from '../shared/infrastructure/ai/document-pre-processor.engine'
import { UnstructuredPipelineService } from '../shared/infrastructure/ai/unstructured-pipeline.service'
import { AiParseDocumentUseCase } from './pm/use-cases/ai/ai-parse-document.use-case'
import { ConfigModule, ConfigService } from '@nestjs/config'

UseCases.push(
  AiParseDocumentUseCase,
  CheckAppVersionUseCase,
  GetAppVersionPoliciesUseCase,
  UpdateAppVersionPolicyUseCase,
  ToggleAppForceUpdateUseCase,
)

import { SmsModule } from '../shared/infrastructure/sms/sms.module'
import { WhatsappModule } from '../shared/infrastructure/whatsapp/whatsapp.module'
import { SubscriptionModule } from '../domains/subscription/subscription.module'

import { PrismaModule } from '../shared/infrastructure/prisma/prisma.module'

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    S3Module,
    ReceiptModule,
    KYCModule,
    AuthModule,
    SmsModule,
    WhatsappModule,
    SubscriptionModule,
  ],
  providers: [
    AdminAuditEventHandler,
    EmailLogEventHandler,
    InteractionHandler,
    PaymentWebhookHandler,
    CredibilityWebhookHandler,
    WebhookService,
    GoodTenantTenantAppClient,
    GoodTenantAllianceClient,
    BulkInviteService,
    PmPaymentNotificationHandler,
    UnderpaymentNotificationHandler,
    TenantSyncHandler,
    PaymentPostActionsHandler,

    EncryptionService,
    PushNotificationService,
    NotificationService,
    GoogleAnalyticsService,
    PrismaDeviceTokenRepository,
    UnifiedReminderService,
    PaymentConfigurationService,
    PlatformRatesService,
    SavingsConsentPdfService,
    RentalPeriodService,
    QueueDailySequencesUseCase,
    GetQueuedSequencesUseCase,
    TriggerSequencesUseCase,
    DocumentPreProcessorEngine,
    UnstructuredPipelineService,
    GeminiDocumentAiProvider,
    LocalModelAiProvider,
    AbExperimentService,
    {
      provide: DOCUMENT_AI_PROVIDER,
      useFactory: (
        config: ConfigService,
        gemini: GeminiDocumentAiProvider,
        local: LocalModelAiProvider,
      ) => {
        const prov = config.get<string>('AI_DOCUMENT_PROVIDER', 'gemini')
        if (prov === 'local_ollama') return local
        return gemini
      },
      inject: [ConfigService, GeminiDocumentAiProvider, LocalModelAiProvider],
    },
    ...UseCases,
  ],
  exports: [
    AbExperimentService,
    WebhookService,
    GoodTenantTenantAppClient,
    GoodTenantAllianceClient,
    BulkInviteService,
    EncryptionService,
    PushNotificationService,
    NotificationService,
    GoogleAnalyticsService,
    PrismaDeviceTokenRepository,
    UnifiedReminderService,
    PaymentConfigurationService,
    PlatformRatesService,
    SavingsConsentPdfService,
    RentalPeriodService,
    QueueDailySequencesUseCase,
    GetQueuedSequencesUseCase,
    TriggerSequencesUseCase,
    DOCUMENT_AI_PROVIDER,
    DocumentPreProcessorEngine,
    UnstructuredPipelineService,
    ...UseCases,
  ],
})
export class ApplicationModule {}
