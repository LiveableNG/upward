import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { ConfigService } from '@nestjs/config'
import { BaseAuthService } from './base-auth.service'
import { AdminAuthService } from './admin-auth.service'
import { UserAuthService } from './user-auth.service'
import { PmAuthService } from './pm-auth.service'
import { PmEmployeeAuthService } from './pm-employee-auth.service'
import { LandlordAuthService } from './landlord-auth.service'
import { JwtStrategy } from './strategies/jwt.strategy'
import { PrismaModule } from '../../shared/infrastructure/prisma/prisma.module'
import { S3Module } from '../../shared/infrastructure/common/s3/s3.module'

import { SmsModule } from '../../shared/infrastructure/sms/sms.module'
import { InitializeUserSequenceUseCase } from '../use-cases/whatsapp-sequence/initialize-user-sequence.use-case'
import { SyncUserSequenceChannelUseCase } from '../use-cases/sequence/sync-user-sequence-channel.use-case'
import { InitializeEmailSequenceUseCase } from '../use-cases/email-sequence/initialize-email-sequence.use-case'
import { CreditSignupVoucherUseCase } from '../vouchers/use-cases/credit-signup-voucher.use-case'
import { AcceptCoResidentInviteByTokenUseCase } from '../use-cases/co-residents/accept-co-resident-invite-by-token.use-case'

@Module({
  imports: [
    PrismaModule,
    S3Module,
    SmsModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET', 'super-secret-key'),
        signOptions: { expiresIn: '24h' },
      }),
    }),
  ],
  providers: [AdminAuthService, UserAuthService, PmAuthService, PmEmployeeAuthService, LandlordAuthService, BaseAuthService, JwtStrategy, InitializeUserSequenceUseCase, SyncUserSequenceChannelUseCase, InitializeEmailSequenceUseCase, CreditSignupVoucherUseCase, AcceptCoResidentInviteByTokenUseCase],
  exports: [AdminAuthService, UserAuthService, PmAuthService, PmEmployeeAuthService, LandlordAuthService, BaseAuthService, JwtModule, SyncUserSequenceChannelUseCase, CreditSignupVoucherUseCase],
})
export class AuthModule {}
