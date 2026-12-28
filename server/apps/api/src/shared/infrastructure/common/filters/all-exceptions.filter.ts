import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common'
import { FastifyReply, FastifyRequest } from 'fastify'
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service'
import Bugsnag from '@bugsnag/js'
import { EmailService } from '../../../../shared/infrastructure/email/email.service'

const DEFAULT_EXTRA_ALERT_EMAILS = ['victorawotidebe@gmail.com']

function shouldExcludeFromBugsnag(
  exception: any,
  status: number,
  request: FastifyRequest,
): boolean {
  const msg = typeof exception?.message === 'string' ? exception.message : ''

  if (status === 401) {
    if (msg.includes('No refresh token')) return true
    if (msg.includes('No authorization token provided')) return true
    if (msg.includes('Authorization token has expired')) return true
    if (msg.includes('Invalid authorization token')) return true
    if (msg === 'Unauthorized') return true
  }

  if (status === 404 && request.url?.includes('favicon.ico')) return true

  if (status === 400 && exception?.name === 'BadRequestException') return true

  return false
}

@Catch()
@Injectable()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
  ) {}

  async catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<FastifyReply>()
    const request = ctx.getRequest<FastifyRequest>()

    const isHttp = exception instanceof HttpException
    const status = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR
    const message = isHttp ? exception.getResponse() : exception.message || 'Internal server error'

    const isTest = process.env.NODE_ENV === 'test'

    // Always log errors in dev/prod to console
    if (!isTest) {
      const msgStr = typeof message === 'object' ? JSON.stringify(message) : String(message)
      if (status >= 500) {
        this.logger.error(
          `[500 Internal Server Error] ${request.method} ${request.url} - ${msgStr}`,
          exception?.stack || (exception as any)?.message,
        )
      } else {
        this.logger.warn(`[${status}] ${request.method} ${request.url} - ${msgStr}`)
      }
    }

    // 1. Log to Bugsnag — skip noisy/expected errors
    if (!isTest && status >= 400 && !shouldExcludeFromBugsnag(exception, status, request)) {
      Bugsnag.notify(exception as any, (event) => {
        event.addMetadata('request', {
          url: request.url,
          method: request.method,
          body: request.body,
          params: request.params,
          query: request.query,
          ip: request.ip,
        })
      })
    }

    // 2. Log to Database if it is an actual error (>= 400)
    // if (status >= 400) {
    //   try {
    //     await this.prisma.upward_error_log.create({
    //       data: {
    //         message: message instanceof Object ? JSON.stringify(message) : String(message),
    //         stack: (exception as any).stack,
    //         severity: status >= 500 ? 'ERROR' : 'WARNING',
    //         context: JSON.stringify({
    //           url: request.url,
    //           method: request.method,
    //           query: request.query,
    //           params: request.params,
    //           ip: request.ip,
    //         }),
    //       },
    //     })
    //   } catch (logErr) {
    //     console.error('Failed to log error to database', logErr)
    //   }
    // }

    // 3. Email Admin on Critical Errors (500s)
    if (status >= 500) {
      this.notifyAdmins(exception, request, status)
    }

    const payload = isHttp
      ? typeof message === 'object'
        ? message
        : { message }
      : {
          statusCode: status,
          message: 'Internal server error',
          timestamp: new Date().toISOString(),
          path: request.url,
        }

    response.status(status).send({
      ...payload,
      errorId: undefined, // Could attach DB ID here if needed
    })
  }

  private async getAlertRecipients(): Promise<string[]> {
    const developers = await this.prisma.upward_admin.findMany({
      where: { role: 'DEVELOPER' },
      select: { email: true },
    })

    const envEmails = (process.env.CRITICAL_ERROR_ALERT_EMAILS || '')
      .split(',')
      .map((email) => email.trim())
      .filter(Boolean)

    const unique = new Set<string>()
    for (const email of [
      ...developers.map((a) => a.email),
      ...DEFAULT_EXTRA_ALERT_EMAILS,
      ...envEmails,
    ]) {
      const normalized = email?.trim().toLowerCase()
      if (normalized) unique.add(normalized)
    }

    return Array.from(unique)
  }

  private formatExceptionMessage(exception: unknown, status: number): string {
    if (exception instanceof HttpException) {
      const resp = exception.getResponse()
      let detail = ''
      if (typeof resp === 'string') {
        detail = resp
      } else if (resp && typeof resp === 'object') {
        const obj = resp as Record<string, any>
        if (typeof obj.error?.message === 'string') {
          detail = obj.error.message
        } else if (Array.isArray(obj.message)) {
          detail = obj.message.join(', ')
        } else if (typeof obj.message === 'string') {
          detail = obj.message
        } else {
          try {
            detail = JSON.stringify(obj).slice(0, 800)
          } catch {
            detail = String(obj)
          }
        }
      }
      return detail ? `[HTTP ${status}] ${detail}` : `[HTTP ${status}] ${exception.message}`
    }

    return (exception as any)?.message || String(exception)
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
  }

  private async notifyAdmins(
    exception: unknown,
    request: FastifyRequest,
    status: number,
  ) {
    try {
      const adminEmails = await this.getAlertRecipients()
      if (adminEmails.length === 0) return

      const errorTime = new Date().toLocaleString()
      const subject = `[CRITICAL ERROR] ${request.method} ${request.url}`
      const formattedMessage = this.escapeHtml(
        this.formatExceptionMessage(exception, status),
      )
      const stackSnippet = this.escapeHtml(
        (exception as any)?.stack?.split('\n').slice(0, 10).join('\n') ||
          'No stack trace available',
      )

      const html = `
        <div style="font-family: sans-serif; background: #fee2e2; padding: 24px; border-radius: 12px; border: 1px solid #dc2626;">
          <h2 style="color: #991b1b; margin-top: 0;">Server Error Alert</h2>
          <p>A critical error occurred on the Upward API at <strong>${errorTime}</strong>.</p>
          
          <div style="background: #ffffff; padding: 16px; border-radius: 8px; border: 1px solid #fca5a5; margin-top: 20px;">
            <p style="margin: 0; font-size: 14px;"><strong>Endpoint:</strong> ${this.escapeHtml(`${request.method} ${request.url}`)}</p>
            <p style="margin: 8px 0 0 0; font-size: 14px;"><strong>Message:</strong> ${formattedMessage}</p>
          </div>
          
          <p style="margin-top: 20px; font-size: 12px; font-weight: 700; text-transform: uppercase; color: #991b1b;">Stack Trace Snippet:</p>
          <pre style="background: #111827; color: #f3f4f6; padding: 16px; border-radius: 8px; overflow-x: auto; font-size: 11px;">${stackSnippet}</pre>

          
          <div style="margin-top: 24px; text-align: center;">
            <a href="https://upward-admin-site.vercel.app/error-logs" style="padding: 12px 24px; background: #dc2626; color: white; text-decoration: none; border-radius: 8px; font-weight: 600;">View Error Logs</a>
          </div>
        </div>
      `

      for (const email of adminEmails) {
        try {
          await this.emailService.sendGenericEmail(email, subject, html)
        } catch (sendErr) {
          this.logger.warn(
            `Failed to send critical error alert to ${email}: ${(sendErr as any)?.message || sendErr}`,
          )
        }
      }
    } catch (err) {
      console.error('Failed to notify admins of error', err)
    }
  }
}
