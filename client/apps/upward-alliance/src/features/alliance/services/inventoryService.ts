import { request } from '@/lib/api-client';

export interface Property {
  id: number;
  uuid: string;
  name: string;
  address?: string;
  area?: string;
  city?: string;
  state?: string;
  country?: string;
  propertyType?: string;
  totalUnits?: number;
  unitCount?: number;
  occupiedUnits?: number;
}

export interface Unit {
  id: number;
  uuid: string;
  propertyId: number;
  unitName: string;
  unitType?: string;
  bedrooms?: number;
  bathrooms?: number;
  rentAmount?: number;
  currency?: string;
  status?: string;
  tenantName?: string;
  property?: {
    id: number;
    uuid: string;
    name: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

export async function getProperties(): Promise<Property[]> {
  const res = await request<{ data?: Property[]; properties?: Property[] } | Property[]>(
    '/pm/properties',
  );
  if (Array.isArray(res)) return res;
  return res.data || res.properties || [];
}

export async function getUnits(propertyUuid?: string): Promise<Unit[]> {
  const path = propertyUuid
    ? `/pm/properties/${propertyUuid}/units`
    : '/pm/units';
  const res = await request<{ data?: Unit[]; units?: Unit[] } | Unit[]>(path);
  if (Array.isArray(res)) return res;
  return res.data || res.units || [];
}
