import { HttpException, HttpStatus } from '@nestjs/common'
import { AllExceptionsFilter } from '../../../../../../src/shared/infrastructure/common/filters/all-exceptions.filter'

describe('AllExceptionsFilter notifyAdmins', () => {
  it('sends critical error alerts to DB DEVELOPER admins and Victor (deduplicated) with real HttpException body', async () => {
    const sendGenericEmail = jest.fn().mockResolvedValue(undefined)
    const prisma = {
      upward_admin: {
        findMany: jest.fn().mockResolvedValue([
          { email: 'abdulsalam.ayeleru@goodtenants.africa' },
          { email: 'VictorAwotidebe@gmail.com' },
        ]),
      },
    } as any
    const emailService = { sendGenericEmail } as any

    const filter = new AllExceptionsFilter(prisma, emailService)
    const exception = new HttpException(
      {
        error: {
          message: 'Undefined array key "preferred_resolution"',
          status_code: 500,
        },
      },
      HttpStatus.INTERNAL_SERVER_ERROR,
    )
    const request = {
      method: 'POST',
      url: '/api/v1/tenant-app/complaints/Qdo02GEwJ3/dispute?propertyUuid=abc',
    } as any

    await (filter as any).notifyAdmins(
      exception,
      request,
      HttpStatus.INTERNAL_SERVER_ERROR,
    )

    expect(sendGenericEmail).toHaveBeenCalledTimes(2)
    expect(sendGenericEmail.mock.calls.map((c: any[]) => c[0])).toEqual([
      'abdulsalam.ayeleru@goodtenants.africa',
      'victorawotidebe@gmail.com',
    ])
    const html = sendGenericEmail.mock.calls[0][2]
    expect(html).toContain('[HTTP 500]')
    expect(html).toContain('Undefined array key "preferred_resolution"')
  })

  it('includes victorawotidebe@gmail.com even when no DEVELOPER admins exist in DB', async () => {
    const sendGenericEmail = jest.fn().mockResolvedValue(undefined)
    const prisma = {
      upward_admin: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    } as any
    const filter = new AllExceptionsFilter(prisma, { sendGenericEmail } as any)

    await (filter as any).notifyAdmins(
      new Error('Boom'),
      { method: 'GET', url: '/api/v1/health' } as any,
      500,
    )

    expect(sendGenericEmail).toHaveBeenCalledTimes(1)
    expect(sendGenericEmail.mock.calls[0][0]).toBe('victorawotidebe@gmail.com')
    expect(sendGenericEmail.mock.calls[0][2]).toContain('Boom')
  })
})
