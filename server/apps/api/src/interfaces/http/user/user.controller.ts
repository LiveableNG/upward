import {
  Controller,
  Post,
  Patch,
  Get,
  Body,
  HttpCode,
  HttpStatus,
  Res,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { UserAuthService } from '../../../application/auth/user-auth.service'
import { JwtAuthGuard } from '../../../application/auth/guards/jwt-auth.guard'
import { CompleteUserProfileUseCase } from '../../../application/use-cases/user/complete-user-profile.use-case'
import { CalculateRentScoreUseCase } from '../../../application/use-cases/user/calculate-rent-score.use-case'
import { GetAvatarUploadUrlUseCase } from '../../../application/use-cases/user/get-avatar-upload-url.use-case'
import { IngestPastRecordsUseCase } from '../../../application/use-cases/user/ingest-past-records.use-case'
import { RequestCredibilityRecordsUseCase } from '../../../application/use-cases/user/request-credibility-records.use-case'
import { GetCredibilityRequestsUseCase } from '../../../application/use-cases/user/get-credibility-requests.use-case'
import { GenerateKYCReportPdfUseCase } from '../../../application/use-cases/user/generate-kyc-report-pdf.use-case'
import { VerifyBvnUseCase } from '../../../application/use-cases/user/verify-bvn.use-case'
import { VerifyKycUseCase } from '../../../application/use-cases/user/verify-kyc.use-case'

import { CheckSlugAvailabilityUseCase } from '../../../application/use-cases/user/check-slug-availability.use-case'
import { AcceptTermsUseCase } from '../../../application/use-cases/user/accept-terms.use-case'
import { DeleteUserAccountUseCase } from '../../../application/use-cases/user/delete-user-account.use-case'
import { RequestDeleteAccountOtpUseCase } from '../../../application/use-cases/user/request-delete-account-otp.use-case'
interface FastifyReply {
  setCookie(name: string, value: string, options: Record<string, unknown>): FastifyReply
  clearCookie(name: string, options?: Record<string, unknown>): FastifyReply
  status(code: number): FastifyReply
  send(payload: unknown): void
}

interface FastifyRequest {
  cookies?: Record<string, string>
  user?: {
    id: string
    email: string
    role: string
  }
}

const REFRESH_COOKIE_NAME = 'user_refresh'
const ACCESS_COOKIE_NAME = 'pay_access_token'

function setUserAuthCookies(reply: FastifyReply, accessToken: string, refreshToken: string) {
  const isProd = process.env['NODE_ENV'] === 'production' || !!process.env['VERCEL']

  // Clear PM cookies to ensure mutual exclusivity of active sessions
  const clearOptions = {
    path: '/',
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? 'none' : 'lax') as any,
  }
  reply.clearCookie('pm_refresh', clearOptions)
  reply.clearCookie('pm_access_token', clearOptions)

  reply.setCookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60, // 7 days
  })

  reply.setCookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60, // 7 days (keep alive for middleware)
  })
}

function clearUserAuthCookies(reply: FastifyReply) {
  const isProd = process.env['NODE_ENV'] === 'production' || !!process.env['VERCEL']
  const options = {
    path: '/',
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? 'none' : 'lax') as any,
  }

  reply.clearCookie(REFRESH_COOKIE_NAME, options)
  reply.clearCookie(ACCESS_COOKIE_NAME, options)
  reply.clearCookie('pm_refresh', options)
  reply.clearCookie('pm_access_token', options)
}

function isMobileClient(req: any): boolean {
  const p = (req.headers?.['x-client-platform'] || '').toLowerCase()
  return p === 'capacitor' || p === 'ios' || p === 'android' || /capacitor/i.test(req.headers?.['user-agent'] || '')
}

@Controller('user/auth')
export class UserController {
  constructor(
    private readonly userAuthService: UserAuthService,
    private readonly completeUserProfile: CompleteUserProfileUseCase,
    private readonly calculateRentScore: CalculateRentScoreUseCase,
    private readonly getAvatarUploadUrl: GetAvatarUploadUrlUseCase,
    private readonly ingestPastRecords: IngestPastRecordsUseCase,
    private readonly requestCredibilityRecords: RequestCredibilityRecordsUseCase,
    private readonly getCredibilityRequests: GetCredibilityRequestsUseCase,
    private readonly generateKYCPdf: GenerateKYCReportPdfUseCase,
    private readonly checkSlugAvailability: CheckSlugAvailabilityUseCase,
    private readonly verifyBvnUseCase: VerifyBvnUseCase,
    private readonly verifyKycUseCase: VerifyKycUseCase,
    private readonly acceptTermsUseCase: AcceptTermsUseCase,
    private readonly deleteUserAccountUseCase: DeleteUserAccountUseCase,
    private readonly requestDeleteAccountOtpUseCase: RequestDeleteAccountOtpUseCase,
  ) { }

  @Post('signup')
  @HttpCode(HttpStatus.CREATED)
  async signup(
    @Req() req: any,
    @Body() body: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      phone?: string;
      rentEndDate?: string;
      address?: string;
      isFromWaitlist?: boolean;
      isFromInvite?: boolean;
      dateOfBirth?: string;
      hearAboutUs?: string;
      voucherCode?: string;
      coResidentInviteToken?: string;
    },
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const ipAddress = req.headers['x-forwarded-for']
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.ip
    const userAgent = req.headers['user-agent']
    const isCapacitor = isMobileClient(req)
    const { refreshToken, ...rest } = await this.userAuthService.signup(body, ipAddress, userAgent)
    req.user = { sub: rest.user.uuid, email: rest.user.email, role: (rest.user as any).role || 'TENANT' }
    req.authResult = rest
    setUserAuthCookies(reply, rest.accessToken, refreshToken)
    reply.status(HttpStatus.CREATED).send(isCapacitor ? { ...rest, refreshToken } : rest)
  }

  @Post('social')
  @HttpCode(HttpStatus.OK)
  async socialSignIn(
    @Req() req: any,
    @Body()
    body: {
      provider: 'google' | 'apple'
      idToken: string
      firstName?: string
      lastName?: string
      voucherCode?: string
      coResidentInviteToken?: string
    },
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const ipAddress = req.headers['x-forwarded-for']
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.ip
    const userAgent = req.headers['user-agent']
    const isCapacitor = isMobileClient(req)
    const { refreshToken, ...rest } = await this.userAuthService.socialSignIn(
      body.provider,
      body.idToken,
      {
        firstName: body.firstName,
        lastName: body.lastName,
        voucherCode: body.voucherCode,
        coResidentInviteToken: body.coResidentInviteToken,
      },
      ipAddress,
      userAgent,
    )
    req.user = { sub: rest.user.uuid, email: rest.user.email, role: (rest.user as any).role || 'TENANT' }
    req.authResult = rest
    setUserAuthCookies(reply, rest.accessToken, refreshToken)
    reply.status(HttpStatus.OK).send(isCapacitor ? { ...rest, refreshToken } : rest)
  }

  @Post('complete-profile')
  @HttpCode(HttpStatus.OK)
  async completeProfile(
    @Req() req: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Body() body: any,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const ipAddress = req.headers['x-forwarded-for']
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.ip
    const userAgent = req.headers['user-agent']
    const isCapacitor = isMobileClient(req)
    const { refreshToken, ...rest } = await this.completeUserProfile.execute({
      email: body.email,
      passwordPlain: body.password,
      fullName: body.fullName || body.name,
      phone: body.phone,
      rentEndDate: body.rentEndDate,
      rentAmount: body.rentAmount,
      address: body.address,
      rentType: body.rentType,
      gender: body.gender,
      dateOfBirth: body.dateOfBirth,
      profilePic: body.profilePic,
      voucherCode: body.voucherCode,
    })
    setUserAuthCookies(reply, rest.accessToken, refreshToken)
    reply.status(HttpStatus.OK).send(isCapacitor ? { ...rest, refreshToken } : rest)
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Req() req: any,
    @Body() body: { email: string; password: string; type?: 'email' | 'phone' },
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const type = body.type || (body.email.startsWith('+') ? 'phone' : 'email');
    const ipAddress = req.headers['x-forwarded-for']
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.ip
    const userAgent = req.headers['user-agent']
    const isCapacitor = isMobileClient(req)
    const { refreshToken, ...rest } = await this.userAuthService.login(body.email, body.password, ipAddress, userAgent, type)
    req.user = { sub: rest.user.uuid, email: rest.user.email, role: (rest.user as any).role || 'TENANT' }
    req.authResult = rest
    setUserAuthCookies(reply, rest.accessToken, refreshToken)
    reply.status(HttpStatus.OK).send(isCapacitor ? { ...rest, refreshToken } : rest)
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: any,
    @Body() body: { refreshToken?: string },
    @Res({ passthrough: false }) reply: FastifyReply
  ) {
    const isCapacitor = isMobileClient(req)
    const token =
      req.cookies?.[REFRESH_COOKIE_NAME] ||
      body?.refreshToken ||
      (req.headers?.['x-refresh-token'] as string)
    if (!token) {
      if (!isCapacitor) {
        clearUserAuthCookies(reply)
      }
      throw new UnauthorizedException('No refresh token')
    }

    try {
      const ipAddress = req.headers['x-forwarded-for']
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip
      const userAgent = req.headers['user-agent']
      const { refreshToken, ...rest } = await this.userAuthService.refreshAccessToken(token, ipAddress, userAgent)
      setUserAuthCookies(reply, rest.accessToken, refreshToken)
      reply.status(HttpStatus.OK).send(isCapacitor ? { ...rest, refreshToken } : rest)
    } catch (err) {
      if (!isCapacitor) {
        clearUserAuthCookies(reply)
      }
      throw err
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: any, @Res({ passthrough: false }) reply: FastifyReply) {
    const refreshToken =
      req.cookies?.[REFRESH_COOKIE_NAME] ||
      req.body?.refreshToken ||
      (req.headers?.['x-refresh-token'] as string)
    if (refreshToken) {
      await this.userAuthService.revokeSession(refreshToken)
    }

    clearUserAuthCookies(reply)
    reply.status(HttpStatus.OK).send({ message: 'Logged out' })
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async me(@Req() req: FastifyRequest) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request')
    }
    return this.userAuthService.getProfile(req.user.id)
  }

  @Get('score-profile')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getScoreProfile(@Req() req: FastifyRequest) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request')
    }
    return this.calculateRentScore.execute(req.user.id)
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async updateProfile(@Req() req: FastifyRequest, @Body() body: any) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request')
    }
    const user = await this.userAuthService.updateProfile(req.user.id, body)
    return { success: true, user }
  }

  @Post('avatar-upload-url')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getAvatarUploadUrlRequest(
    @Req() req: FastifyRequest,
    @Body() body: { contentType: string; filename: string },
  ) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request')
    }
    return this.getAvatarUploadUrl.execute(req.user.id, body.contentType, body.filename)
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(@Req() req: FastifyRequest, @Body() body: { current: string; new: string }) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request')
    }
    await this.userAuthService.changePassword(req.user.id, body.current, body.new)
    return { success: true, message: 'Password changed successfully' }
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() body: { email: string }) {
    await this.userAuthService.forgotPassword(body.email)
    return { success: true, message: 'If the email exists, a reset code has been sent.' }
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() body: { email: string; otp: string; new: string }) {
    await this.userAuthService.resetPassword(body.email, body.otp, body.new)
    return { success: true, message: 'Password reset successful' }
  }

  @Post('verify-reset-otp')
  @HttpCode(HttpStatus.OK)
  async verifyResetOTP(@Body() body: { email: string; otp: string }) {
    return this.userAuthService.verifyResetOTP(body.email, body.otp)
  }

  @Post('check-email')
  @HttpCode(HttpStatus.OK)
  async checkEmail(@Body() body: { email: string; type?: 'email' | 'phone' }) {
    const type = body.type || (body.email.startsWith('+') ? 'phone' : 'email');
    return this.userAuthService.checkEmail(body.email, type)
  }

  @Post('request-otp')
  @HttpCode(HttpStatus.OK)
  async requestOTP(@Body() body: { email: string; context: 'SIGNUP' | 'LOGIN' | 'INVITE' | 'PAYMENT'; type?: 'email' | 'phone'; channel?: 'SMS' | 'WHATSAPP' }) {
    const type = body.type || (body.email.startsWith('+') ? 'phone' : 'email');
    return this.userAuthService.requestOTP(body.email, body.context, type, body.channel || 'SMS')
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOTP(@Body() body: { email: string; otp: string; context: string; type?: 'email' | 'phone' }) {
    const type = body.type || (body.email.startsWith('+') ? 'phone' : 'email');
    return this.userAuthService.verifyOTP(body.email, body.otp, body.context, true, type)
  }

  @Post('otp-login')
  @HttpCode(HttpStatus.OK)
  async otpLogin(
    @Req() req: any,
    @Body() body: { email: string; otp: string; type?: 'email' | 'phone' },
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const type = body.type || (body.email.startsWith('+') ? 'phone' : 'email');
    const verification = await this.userAuthService.verifyOTP(body.email, body.otp, 'LOGIN', true, type)
    if (!verification.success || !verification.user) {
      throw new UnauthorizedException(verification.message || 'Invalid verification code')
    }

    const user = verification.user;

    const ipAddress = req.headers['x-forwarded-for']
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.ip
    const userAgent = req.headers['user-agent']
    const isCapacitor = isMobileClient(req)
    const { refreshToken, ...rest } = await this.userAuthService.generateFullAuthResponse(user, ipAddress, userAgent)
    req.user = { sub: rest.user.uuid, email: rest.user.email, role: (rest.user as any).role || 'TENANT' }
    req.authResult = rest
    setUserAuthCookies(reply, rest.accessToken, refreshToken)
    reply.status(HttpStatus.OK).send(isCapacitor ? { ...rest, refreshToken } : rest)
  }

  @Post('verify-bvn')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async verifyBvn(
    @Req() req: FastifyRequest,
    @Body() body: { bvn: string },
  ) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request')
    }
    return this.verifyBvnUseCase.execute(req.user.id, body.bvn)
  }

  @Post('verify-kyc')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async verifyKyc(
    @Req() req: FastifyRequest,
    @Body() body: { type: 'BVN' | 'NIN'; idNumber: string },
  ) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request')
    }
    return this.verifyKycUseCase.execute(req.user.id, body)
  }

  @Post('past-records')

  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async ingestRecords(
    @Req() req: FastifyRequest,
    @Body() body: { propertyUuid: string; records: any[] }
  ) {
    if (!req.user?.id) throw new UnauthorizedException('No user in request');
    return this.ingestPastRecords.execute(req.user.id, body);
  }

  @Post('request-records')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async submitRequestRecords(
    @Req() req: FastifyRequest,
    @Body() body: any
  ) {
    if (!req.user?.id) throw new UnauthorizedException('No user in request');
    return this.requestCredibilityRecords.execute(req.user.id, body);
  }

  @Get('credibility-requests')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async fetchCredibilityRequests(@Req() req: FastifyRequest) {
    if (!req.user?.id) throw new UnauthorizedException('No user in request');
    return this.getCredibilityRequests.execute(req.user.id);
  }

  @Get('credibility/pdf')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async downloadCredibilityPdf(
    @Req() req: FastifyRequest,
    @Res() reply: any
  ) {
    if (!req.user?.id) throw new UnauthorizedException('No user in request');
    const buffer = await this.generateKYCPdf.execute(req.user.id);
    
    reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename=Credibility_Report_${req.user.id}.pdf`)
      .send(buffer);
  }

  @Get('check-slug/:slug')
  @HttpCode(HttpStatus.OK)
  async checkSlug(@Req() req: any) {
    const slug = req.params.slug;
    return this.checkSlugAvailability.execute(slug);
  }

  @Post('accept-terms')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async acceptTerms(@Req() req: FastifyRequest, @Body() body: { version?: string }) {
    if (!req.user?.id) throw new UnauthorizedException('No user in request');
    return this.acceptTermsUseCase.execute(req.user.id, body?.version);
  }

  @Post('delete-account/request-otp')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async requestDeleteAccountOtp(@Req() req: FastifyRequest) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request');
    }
    return this.requestDeleteAccountOtpUseCase.execute(req.user.id);
  }

  @Post('delete-account')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async deleteAccount(
    @Req() req: FastifyRequest,
    @Body() body: { reason?: string; otp: string },
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    if (!req.user?.id) {
      throw new UnauthorizedException('No user in request');
    }

    const result = await this.deleteUserAccountUseCase.execute({
      userUuid: req.user.id,
      reason: body?.reason,
      otp: body?.otp,
    });

    clearUserAuthCookies(reply);
    reply.status(HttpStatus.OK).send(result);
  }
}

