/* eslint-disable @typescript-eslint/no-explicit-any */
import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service';
import { PmActorContext } from '../../../domains/pm/types/pm-actor-context';

/**
 * Returns `null` if the actor has unrestricted access to all company properties
 * (Owner PM or Admin employee with accessLevel === 'ALL').
 * Returns a concrete array of allowed `upward_pm_property.id` values for `CUSTOM` employees.
 */
export async function resolveEmployeeAllowedPropertyIds(
  prisma: PrismaService | undefined,
  actor?: PmActorContext,
): Promise<number[] | null> {
  if (!actor || !actor.isEmployee || actor.accessLevel !== 'CUSTOM' || !actor.employeeId) {
    return null;
  }
  if (!prisma) return [];

  const assignments = await (prisma as any).upward_pm_employee_property.findMany({
    where: { employeeId: actor.employeeId },
    select: { propertyId: true },
  });

  return assignments.map((a: { propertyId: number }) => a.propertyId);
}

/**
 * Resolves the canonical `upward_pm_property.id` for a listing (either directly via targetPropertyId
 * or indirectly via targetUnitId -> propertyId) and enforces `CUSTOM` employee assignment.
 */
export async function assertEmployeeListingAccess(
  prisma: PrismaService | undefined,
  actor: PmActorContext | undefined,
  listing: { targetPropertyId?: number | null; targetUnitId?: number | null },
): Promise<void> {
  const allowedIds = await resolveEmployeeAllowedPropertyIds(prisma, actor);
  if (allowedIds === null) return;

  let propertyId = listing.targetPropertyId ?? null;
  if (!propertyId && listing.targetUnitId && prisma) {
    const unit = await (prisma as any).upward_pm_unit.findUnique({
      where: { id: listing.targetUnitId },
      select: { propertyId: true },
    });
    propertyId = unit?.propertyId ?? null;
  }

  if (!propertyId || !allowedIds.includes(propertyId)) {
    throw new ForbiddenException(
      'You do not have access to manage listings or deals for this property.',
    );
  }
}

/**
 * Enforces that a `CUSTOM` employee has access to a specific property UUID (e.g. in bulk upload).
 */
export async function assertEmployeePropertyUuidAccess(
  prisma: PrismaService | undefined,
  actor: PmActorContext | undefined,
  propertyUuid?: string | null,
): Promise<void> {
  const allowedIds = await resolveEmployeeAllowedPropertyIds(prisma, actor);
  if (allowedIds === null) return;

  if (!propertyUuid || !prisma) {
    throw new ForbiddenException(
      'Assigned team members can only publish units under their assigned properties.',
    );
  }

  const prop = await (prisma as any).upward_pm_property.findUnique({
    where: { uuid: propertyUuid },
    select: { id: true },
  });

  if (!prop || !allowedIds.includes(prop.id)) {
    throw new ForbiddenException('You do not have access to this property.');
  }
}

export interface ListingCreatorInfo {
  name: string;
  email: string | null;
  role: 'Owner' | 'Admin' | 'Team Member';
}

/**
 * Resolves the creator ("Created by") for a batch of company Alliance listings
 * from `upward_pm_activity_log` without requiring a schema migration.
 * Only populates attribution when the company has team members or an employee created a listing.
 */
export async function resolveListingCreatorsMap(
  prisma: PrismaService | undefined,
  ownerPmId: number,
  listingUuids: string[],
): Promise<Map<string, ListingCreatorInfo>> {
  const result = new Map<string, ListingCreatorInfo>();
  if (!prisma || listingUuids.length === 0) return result;

  const [employeeCount, logs] = await Promise.all([
    (prisma as any).upward_pm_employee.count({ where: { ownerPmId } }),
    (prisma as any).upward_pm_activity_log.findMany({
      where: {
        pmId: ownerPmId,
        action: 'CREATE_ALLIANCE_LISTING',
        entityType: 'ALLIANCE_LISTING',
        entityId: { in: listingUuids },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        entityId: true,
        employeeId: true,
      },
    }),
  ]);

  const hasEmployeeLog = logs.some((l: any) => Boolean(l.employeeId));
  if (employeeCount === 0 && !hasEmployeeLog) {
    return result;
  }

  const employeeIds = Array.from(
    new Set(
      logs
        .map((l: any) => l.employeeId)
        .filter((id: any): id is number => typeof id === 'number'),
    ),
  );

  const [employees, ownerProfile] = await Promise.all([
    employeeIds.length > 0
      ? (prisma as any).upward_pm_employee.findMany({
          where: { id: { in: employeeIds } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            accessLevel: true,
          },
        })
      : Promise.resolve([]),
    (prisma as any).upward_alliance_pm_profile.findUnique({
      where: { pmId: ownerPmId },
      select: {
        displayName: true,
        companyName: true,
        email: true,
      },
    }),
  ]);

  const employeeById = new Map<number, ListingCreatorInfo>();
  for (const emp of employees) {
    const fullName = `${emp.firstName || ''} ${emp.lastName || ''}`.trim();
    employeeById.set(emp.id, {
      name: fullName || emp.email || 'Team Member',
      email: emp.email || null,
      role: emp.accessLevel === 'ALL' ? 'Admin' : 'Team Member',
    });
  }

  const ownerFullName =
    ownerProfile?.displayName ||
    ownerProfile?.companyName ||
    ownerProfile?.email ||
    'Account Owner';

  const ownerInfo: ListingCreatorInfo = {
    name: ownerFullName,
    email: ownerProfile?.email || null,
    role: 'Owner',
  };

  const logByUuid = new Map<string, number | null>();
  for (const log of logs) {
    if (log.entityId && !logByUuid.has(log.entityId)) {
      logByUuid.set(log.entityId, log.employeeId ?? null);
    }
  }

  for (const uuid of listingUuids) {
    const empId = logByUuid.get(uuid) ?? null;
    if (empId && employeeById.has(empId)) {
      result.set(uuid, employeeById.get(empId)!);
    } else {
      result.set(uuid, ownerInfo);
    }
  }

  return result;
}
