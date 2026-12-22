import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { IPaymentGateway, PAYMENT_GATEWAY } from '../../../domains/payments/payment.repository';
import { ConfigService } from '@nestjs/config';
import { PaymentConfigurationService } from '../../../shared/infrastructure/common/payment-config.service';
import { EncryptionService } from '../../../shared/infrastructure/common/encryption.service';
import { AllianceNotificationService } from '../../alliance/services/alliance-notification.service';
import * as crypto from 'crypto';

export interface ResolvedSettlementDestination {
  key: string;
  accountNumber: string;
  bankCode: string;
  accountName?: string;
  sourceType: 'MANUAL_ACCOUNT' | 'SUBACCOUNT' | 'SPLIT';
  sourceId: number;
}

@Injectable()
export class ProcessHourlySettlementsUseCase {
  private readonly logger = new Logger(ProcessHourlySettlementsUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: IPaymentGateway,
    private readonly configService: ConfigService,
    private readonly paymentConfig: PaymentConfigurationService,
    private readonly encryption: EncryptionService,
    @Optional() private readonly allianceNotifications?: AllianceNotificationService,
  ) {}

  async execute() {
    this.logger.log('Starting hourly settlement and refund processing...');

    await this.processVerifiedSettlements();
    await this.processPendingRefunds();

    this.logger.log('Hourly processing completed.');
  }

  resolveSettlementDestination(tx: any): ResolvedSettlementDestination | null {
    const pr = tx.paymentRequest;
    if (!pr) return null;

    // 1. Primary Settlement Account (settlementAccount or manualAccount) bound to the Payment Request
    const directManualAcc = pr.settlementAccount?.manualAccount || pr.manualAccount;
    if (directManualAcc) {
      const rawAccNum = directManualAcc.accountNumber;
      const accNum = rawAccNum ? (rawAccNum.includes(':') ? this.encryption.decrypt(rawAccNum) : rawAccNum).trim() : '';
      const bankCode = directManualAcc.bankCode ? String(directManualAcc.bankCode).trim() : '';
      const rawAccName = directManualAcc.accountName;
      const accName = rawAccName ? (rawAccName.includes(':') ? this.encryption.decrypt(rawAccName) : rawAccName).trim() : undefined;

      if (accNum && bankCode) {
        return {
          key: `${bankCode}:${accNum}`,
          accountNumber: accNum,
          bankCode,
          accountName: accName,
          sourceType: 'MANUAL_ACCOUNT',
          sourceId: directManualAcc.id,
        };
      }
    }

    // 2. Legacy Provider Subaccount (subaccount) bound to the Payment Request
    if (pr.subaccount) {
      const rawAccNum = pr.subaccount.accountNumber;
      const accNum = rawAccNum ? (rawAccNum.includes(':') ? this.encryption.decrypt(rawAccNum) : rawAccNum).trim() : '';
      const bankCode = pr.subaccount.bankCode ? String(pr.subaccount.bankCode).trim() : '';
      const rawBusName = pr.subaccount.businessName;
      const busName = rawBusName ? (rawBusName.includes(':') ? this.encryption.decrypt(rawBusName) : rawBusName).trim() : undefined;

      if (accNum && bankCode) {
        return {
          key: `${bankCode}:${accNum}`,
          accountNumber: accNum,
          bankCode,
          accountName: busName,
          sourceType: 'SUBACCOUNT',
          sourceId: pr.subaccount.id,
        };
      }
    }

    // Never guess or fall back to current property relationships at runtime.
    return null;
  }

  private async processVerifiedSettlements() {
    // 1. Find all verified transactions ready for settlement
    const transactions = await this.prisma.upward_transaction.findMany({
      where: {
        settlementStatus: 'VERIFIED',
        status: 'SUCCESS',
        isManual: false,
      },
      include: {
        paymentRequest: {
          include: {
            settlementAccount: { include: { manualAccount: true } },
            manualAccount: true,
            subaccount: true,
            userProperty: {
              include: { pmUnit: true }
            }
          }
        },
        settlementSplits: true,
        user: true
      }
    });

    if (transactions.length === 0) return;

    // 2. Group by Payment-Bound Settlement Destination Key (bankCode:accountNumber)
    interface SettlementTargetItem {
      tx: any;
      split?: any;
      amount: number;
    }
    const groups = new Map<string, { destination: ResolvedSettlementDestination; items: SettlementTargetItem[] }>();

    for (const tx of transactions) {
      const pendingSplits = (tx as any).settlementSplits?.filter((s: any) => s.settlementStatus === 'PENDING') || [];
      if (pendingSplits.length > 0) {
        for (const s of pendingSplits) {
          const rawAcc = s.accountNumber || '';
          const accNum = rawAcc.includes(':') ? this.encryption.decrypt(rawAcc) : rawAcc;
          const bankCode = String(s.bankCode || '').trim();
          if (!accNum || !bankCode) continue;

          const destKey = `${bankCode}:${accNum}`;
          const destination: ResolvedSettlementDestination = {
            key: destKey,
            accountNumber: accNum,
            bankCode,
            accountName: s.accountName,
            sourceType: 'SPLIT',
            sourceId: s.id
          };

          if (!groups.has(destKey)) {
            groups.set(destKey, { destination, items: [] });
          }
          groups.get(destKey)!.items.push({ tx, split: s, amount: s.amount });
        }
      } else {
        const destination = this.resolveSettlementDestination(tx);
        if (!destination) {
          this.logger.error(
            `[FLAGGED_FOR_REVIEW] Transaction ${tx.reference} (ID: ${tx.id}, PR: ${tx.paymentRequestId}) has NO valid bound settlement destination. Skipping automated settlement until destination is configured.`
          );
          continue;
        }

        let settleableAmt = 0;
        if (tx.lineItems && Array.isArray(tx.lineItems)) {
          const settleableItems = (tx.lineItems as any[]).filter(item => 
            item.name === 'Rent' || 
            (!['Fee', 'Overpayment', 'Package'].includes(item.category) && 
             !item.name.toLowerCase().includes('fee') && 
             !item.name.toLowerCase().includes('benefit') && 
             !item.name.toLowerCase().includes('package'))
          );
          if (settleableItems.length > 0) {
            settleableAmt = settleableItems.reduce((sum, item) => sum + (item.amount || 0), 0);
          } else {
            const fee = this.paymentConfig.getProcessingFee();
            settleableAmt = Math.max(0, tx.amount - fee);
          }
        } else {
          const fee = this.paymentConfig.getProcessingFee();
          settleableAmt = Math.max(0, tx.amount - fee);
        }

        if (settleableAmt > 0) {
          if (!groups.has(destination.key)) {
            groups.set(destination.key, { destination, items: [] });
          }
          groups.get(destination.key)!.items.push({ tx, split: undefined, amount: settleableAmt });
        }
      }
    }

    // 3. Process each group (Bundled Settlement)
    for (const [destKey, { destination, items }] of groups.entries()) {
      let batch: any = null;
      const txs = Array.from(new Set(items.map(it => it.tx)));
      const splitItems = items.filter(it => Boolean(it.split));
      const nonSplitTxs = Array.from(new Set(items.filter(it => !it.split).map(it => it.tx)));
      const splitIds = splitItems.map(it => it.split.id);
      const nonSplitTxIds = nonSplitTxs.map(t => t.id);

      const revertLocks = async () => {
        if (splitIds.length > 0) {
          await this.prisma.upward_transaction_settlement_split.updateMany({
            where: {
              id: { in: splitIds },
              settlementStatus: 'PROCESSING',
            },
            data: {
              settlementStatus: 'PENDING',
            },
          });
        }
        if (nonSplitTxIds.length > 0) {
          await this.prisma.upward_transaction.updateMany({
            where: {
              id: { in: nonSplitTxIds },
              settlementStatus: 'PROCESSING',
            },
            data: {
              settlementStatus: 'VERIFIED',
            },
          });
        }
      };

      try {
        const totalRentToSettle = items.reduce((sum, it) => sum + it.amount, 0);

        if (totalRentToSettle <= 0) continue;

        // Generate a deterministic reference per destination & split set (keeps legacy non-split references backward-compatible)
        const sortedTxIds = txs.map(t => t.id).sort((a, b) => a - b).join(',');
        const sortedSplitIds = [...splitIds].sort((a, b) => a - b).join(',');
        const hashSeed =
          splitIds.length > 0
            ? `${destKey}|splits:${sortedSplitIds}|txs:${sortedTxIds}`
            : sortedTxIds;
        const hash = crypto.createHash('md5').update(hashSeed).digest('hex').substring(0, 16);
        const transferReference = `BATCH-SETTLE-${hash}`;
        let finalReference = transferReference;

        // Check if a batch already exists with the primary reference
        const existingBatch = await this.prisma.upward_settlement_batch.findUnique({
          where: { transferReference }
        });

        if (existingBatch) {
          if (existingBatch.status === 'COMPLETED') {
            this.logger.warn(`Batch for reference ${transferReference} was already COMPLETED. Reconciling status and skipping transfer.`);
            for (const it of splitItems) {
              await this.prisma.upward_transaction_settlement_split.update({
                where: { id: it.split.id },
                data: {
                  settlementStatus: 'SETTLED',
                  batchId: existingBatch.id,
                  transferReference: existingBatch.transferReference,
                },
              });
              if (
                typeof it.split.lineItemName === 'string' &&
                it.split.lineItemName.startsWith('Alliance Commission')
              ) {
                await (this.prisma as any).upward_alliance_commission.updateMany({
                  where: {
                    sourceTransactionId: it.tx.id,
                    status: 'EARNED',
                  },
                  data: {
                    status: 'PAID',
                    paidAt: new Date(),
                    notes: `Auto-settled via hourly payout batch (${existingBatch.transferReference})`,
                  },
                });
              }
            }
            for (const t of txs) {
              const remainingPending = await this.prisma.upward_transaction_settlement_split.count({
                where: { transactionId: t.id, settlementStatus: { not: 'SETTLED' } },
              });
              if (remainingPending === 0) {
                await this.prisma.upward_transaction.update({
                  where: { id: t.id },
                  data: {
                    settlementStatus: 'SETTLED',
                    settlementBatchId: existingBatch.id,
                  },
                });
              }
            }
            continue;
          }

          if (existingBatch.status === 'PENDING') {
            this.logger.warn(`Batch for reference ${transferReference} is PENDING. Skipping to avoid double transfer.`);
            continue;
          }

          const retrySuffix = `-RETRY-${Date.now()}`;
          finalReference = `${transferReference}${retrySuffix}`;
        }

        // Atomically lock split rows (for split-based payouts) and/or parent transactions (for legacy non-split payouts)
        // Locking at the split level allows multiple destinations on the same transaction to settle in the same run.
        if (splitIds.length > 0) {
          const splitLockResult = await this.prisma.upward_transaction_settlement_split.updateMany({
            where: {
              id: { in: splitIds },
              settlementStatus: 'PENDING',
            },
            data: {
              settlementStatus: 'PROCESSING',
            },
          });

          if (splitLockResult.count !== splitIds.length) {
            this.logger.warn(
              `Could not lock all settlement splits for destination ${destKey}. Expected: ${splitIds.length}, Got: ${splitLockResult.count}. Skipping.`,
            );
            await revertLocks();
            continue;
          }
        }

        if (nonSplitTxIds.length > 0) {
          const lockResult = await this.prisma.upward_transaction.updateMany({
            where: {
              id: { in: nonSplitTxIds },
              settlementStatus: 'VERIFIED'
            },
            data: {
              settlementStatus: 'PROCESSING'
            }
          });

          if (lockResult.count !== nonSplitTxIds.length) {
            this.logger.warn(
              `Could not lock all transactions for destination ${destKey}. Expected: ${nonSplitTxIds.length}, Got: ${lockResult.count}. Skipping.`
            );
            await revertLocks();
            continue;
          }
        }

        // Create Batch Record
        try {
          batch = await this.prisma.upward_settlement_batch.create({
            data: {
              landlordId: destKey,
              totalAmount: totalRentToSettle,
              status: 'PENDING',
              transferReference: finalReference
            }
          });
        } catch (dbError: any) {
          this.logger.error(
            `Failed to create settlement batch record for ${destKey} (possible duplicate): ${dbError.message}`
          );
          await revertLocks();
          continue;
        }

        // Initiate ONE Bundled Transfer to Landlord Bank Destination
        this.logger.log(`Settling batch ${batch.uuid}: ₦${totalRentToSettle} for ${txs.length} transactions to ${destination.accountNumber} (${destination.bankCode})`);
        
        let finalNarration = `Upward Batch Settlement: ${txs.length} properties`
        if (txs.length === 1) {
          const tenant = txs[0]?.user
          const unit = txs[0]?.paymentRequest?.userProperty?.pmUnit
          const externalUnit = txs[0]?.propertyAddress || txs[0]?.paymentRequest?.description
          
          let tenantName = 'Tenant'
          if (tenant) {
            const fName = tenant.firstName ? (tenant.firstName.includes(':') ? this.encryption.decrypt(tenant.firstName) : tenant.firstName) : ''
            const lName = tenant.lastName ? (tenant.lastName.includes(':') ? this.encryption.decrypt(tenant.lastName) : tenant.lastName) : ''
            tenantName = `${fName} ${lName}`.trim() || 'Tenant'
          }
          
          let unitName = unit?.unitName || externalUnit || 'N/A'
          const unitDesc = unitName !== 'N/A' ? ` (Unit: ${unitName})` : ''
          finalNarration = `Upward: ${tenantName}${unitDesc}`
          // Truncate to avoid Paystack narration limit (100 chars)
          if (finalNarration.length > 80) finalNarration = finalNarration.substring(0, 80)
        }

        // Link transactions and splits to the PENDING batch BEFORE initiating transfer
        // so async Server Approval and transfer webhooks (success/rejected/failed) can reconcile them.
        await this.prisma.upward_transaction.updateMany({
          where: {
            id: { in: txs.map(t => t.id) },
            settlementStatus: 'PROCESSING'
          },
          data: {
            settlementBatchId: batch.id
          }
        });

        for (const it of items) {
          if (it.split) {
            await this.prisma.upward_transaction_settlement_split.update({
              where: { id: it.split.id },
              data: {
                batchId: batch.id,
                transferReference: finalReference,
              }
            });
          }
        }

        const transferRes = await this.paymentGateway.initiateTransfer({
          amount: totalRentToSettle,
          accountNumber: destination.accountNumber,
          bankCode: destination.bankCode,
          reference: finalReference,
          narration: finalNarration
        });

        const transferStatus = String(transferRes?.data?.status || '').toLowerCase();
        if (transferStatus === 'received') {
          this.logger.log(
            `Settlement Batch ${batch.uuid} received by Paystack (awaiting async Server Approval). Leaving batch PENDING until transfer webhook arrives.`,
          );
          continue;
        }

        // Update Transactions, Splits and Batch status
        for (const it of items) {
          if (it.split) {
            await this.prisma.upward_transaction_settlement_split.update({
              where: { id: it.split.id },
              data: {
                settlementStatus: 'SETTLED',
                batchId: batch.id,
                transferReference: finalReference,
              }
            });

            // Sync Alliance Agent Commission ledger EARNED -> PAID when commission split settles
            if (
              typeof it.split.lineItemName === 'string' &&
              it.split.lineItemName.startsWith('Alliance Commission')
            ) {
              const earnedComms = await (this.prisma as any).upward_alliance_commission.findMany({
                where: {
                  sourceTransactionId: it.tx.id,
                  status: 'EARNED',
                },
                select: { id: true, referringPmId: true, commissionAmount: true },
              });
              if (earnedComms.length > 0) {
                await (this.prisma as any).upward_alliance_commission.updateMany({
                  where: {
                    id: { in: earnedComms.map((c: any) => c.id) },
                  },
                  data: {
                    status: 'PAID',
                    paidAt: new Date(),
                    notes: `Auto-settled via hourly payout batch (${finalReference})`,
                  },
                });
                if (this.allianceNotifications) {
                  for (const comm of earnedComms) {
                    const amtFormatted = this.allianceNotifications.formatNaira(comm.commissionAmount);
                    await this.allianceNotifications.notifyPm(comm.referringPmId, {
                      title: 'Commission Paid Out',
                      message: `Your ${amtFormatted} Alliance commission has been remitted to your bank account (Ref: ${finalReference}).`,
                      type: 'ALLIANCE_COMMISSION_PAID',
                      url: '/commissions',
                      email: {
                        subject: `Commission Paid: ${amtFormatted}`,
                        heading: 'Your Commission Payout Has Been Sent',
                        bodyHtml: `<p>Your Alliance commission of <strong>${amtFormatted}</strong> has been transferred to your verified bank account.</p><p><strong>Transfer Reference:</strong> <code>${finalReference}</code></p>`,
                        ctaLabel: 'View Commission Ledger',
                        ctaUrl: '/commissions',
                      },
                    });
                  }
                }
              }
            }
          }
        }

        for (const t of txs) {
          const remainingPending = await this.prisma.upward_transaction_settlement_split.count({
            where: { transactionId: t.id, settlementStatus: { not: 'SETTLED' } }
          });
          if (remainingPending === 0) {
            await this.prisma.upward_transaction.update({
              where: { id: t.id },
              data: {
                settlementStatus: 'SETTLED',
                settlementBatchId: batch.id
              }
            });
          }
        }

        await this.prisma.upward_settlement_batch.update({
          where: { id: batch.id },
          data: { status: 'COMPLETED' }
        });

        this.logger.log(`Settlement Batch Completed: ₦${totalRentToSettle} settled for batch ${batch.uuid}`);
        
      } catch (e: any) {
        this.logger.error(`Failed to process settlement for ${destKey}: ${e.message}`);
        // Revert locked splits / transactions so they retry cleanly on the next run
        await revertLocks();
        if (batch) {
          for (const it of items) {
            if (it.split) {
              await this.prisma.upward_transaction_settlement_split.update({
                where: { id: it.split.id },
                data: {
                  batchId: null,
                  transferReference: null,
                }
              }).catch(() => {});
            }
          }
          await this.prisma.upward_settlement_batch.update({
            where: { id: batch.id },
            data: { status: 'FAILED' }
          }).catch(err => this.logger.error(`Failed to mark batch ${batch.id} as FAILED: ${err.message}`));
        }
      }
    }
  }

  private async processPendingRefunds() {
    // 1. Find all transactions pending refund that are NOT managed by a Property Manager
    const transactions = await this.prisma.upward_transaction.findMany({
      where: {
        settlementStatus: 'PENDING_REFUND',
        status: 'SUCCESS',
        OR: [
          { paymentRequestId: null },
          {
            paymentRequest: {
              OR: [
                { userPropertyId: null },
                {
                  userProperty: {
                    pmId: null
                  }
                }
              ]
            }
          }
        ]
      },
      include: {
        user: {
          include: { bankDetails: true }
        }
      }
    });

    for (const tx of transactions) {
      if (!tx.user.bankDetails) {
        this.logger.log(`Refund pending for User ${tx.userId} but no bank details found. Waiting for claim.`);
        const existingLog = await this.prisma.upward_refund_log.findFirst({
          where: { transactionId: tx.id },
          orderBy: { createdAt: 'desc' }
        });
        if (existingLog && existingLog.status !== 'PENDING_DISPATCH') {
          await this.prisma.upward_refund_log.update({
            where: { id: existingLog.id },
            data: { status: 'PENDING_DISPATCH' }
          });
        }
        continue;
      }

      // Atomically lock this transaction for refund processing
      const lockResult = await this.prisma.upward_transaction.updateMany({
        where: {
          id: tx.id,
          settlementStatus: 'PENDING_REFUND'
        },
        data: {
          settlementStatus: 'PROCESSING_REFUND'
        }
      });

      if (lockResult.count === 0) {
        this.logger.warn(`Transaction ${tx.reference} is already being refunded by another worker. Skipping.`);
        continue;
      }

      try {
        const bank = tx.user.bankDetails;
        const refundAmount = tx.amount - this.paymentConfig.getGatewayFee(tx.amount); // Refund everything minus Paystack fee

        this.logger.log(`Initiating automated refund of ₦${refundAmount} to ${bank.accountNumber}`);

        await this.paymentGateway.initiateTransfer({
          amount: refundAmount,
          accountNumber: bank.accountNumber,
          bankCode: bank.bankCode,
          reference: `REFUND-${tx.reference}`,
          narration: `Upward Refund: Full Payment Requirement Not Met`
        });

        await this.prisma.upward_transaction.update({
          where: { id: tx.id },
          data: { settlementStatus: 'REFUNDED' }
        });

        const existingLog = await this.prisma.upward_refund_log.findFirst({
          where: { transactionId: tx.id },
          orderBy: { createdAt: 'desc' }
        });
        if (existingLog) {
          await this.prisma.upward_refund_log.update({
            where: { id: existingLog.id },
            data: {
              status: 'DISPATCHED',
              resolvedAt: new Date(),
              metadata: {
                ...(existingLog.metadata as any || {}),
                transferReference: `REFUND-${tx.reference}`,
                refundedAmount: refundAmount,
                dispatchedAt: new Date()
              }
            }
          });
        }

        this.logger.log(`Refund completed for ${tx.reference}`);
      } catch (e: any) {
        this.logger.error(`Automated refund failed for ${tx.reference}: ${e.message}`);
        // Revert status
        await this.prisma.upward_transaction.update({
          where: { id: tx.id, settlementStatus: 'PROCESSING_REFUND' },
          data: { settlementStatus: 'PENDING_REFUND' }
        }).catch(err => this.logger.error(`Failed to revert transaction status for ${tx.reference}: ${err.message}`));

        const existingLog = await this.prisma.upward_refund_log.findFirst({
          where: { transactionId: tx.id },
          orderBy: { createdAt: 'desc' }
        });
        if (existingLog) {
          await this.prisma.upward_refund_log.update({
            where: { id: existingLog.id },
            data: {
              status: 'FAILED',
              metadata: {
                ...(existingLog.metadata as any || {}),
                failureReason: e.message,
                failedAt: new Date()
              }
            }
          });
        }
      }
    }
  }
}
