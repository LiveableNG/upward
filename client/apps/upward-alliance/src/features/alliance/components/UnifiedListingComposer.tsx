'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Trash2,
  Upload,
  Check,
  Loader2,
  AlertCircle,
  X,
  Copy,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  ArrowRight,
  RotateCcw,
  Building2,
  ShieldCheck,
  Eye,
  FileText,
  Info,
} from 'lucide-react';
import { FormSelect, Modal, useToast } from '@upward/ui';
import { calculateFlexibleRentPlans } from '@upward/client-shared';
import { request } from '@/lib/api-client';
import { compressImageForUpload } from '@/features/alliance/utils/imageCompression';
import { ListingSharingCommissionSection } from '@/features/alliance/components/ListingSharingCommissionSection';
import {
  AllianceDocumentTemplateOption,
  ListingPackageFeesSection,
} from '@/features/alliance/components/ListingPackageFeesSection';
import { ShortletDetailsFields } from '@/features/alliance/components/ShortletDetailsFields';
import type { ShortletCancellationPolicy } from '@upward/client-shared';
import type { AllianceListingPackageFee } from '@/features/alliance/types/alliance.types';

interface ComposerPolicy {
  source: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
  verificationStatus: string;
  isVerifiedPrincipal: boolean;
  isSupervisedSubAgent: boolean;
  isApprovedSubAgent?: boolean;
  canPublish: boolean;
  canLinkInventory: boolean;
  canLinkPrincipalInventory?: boolean;
  canQuickCreateProperty?: boolean;
  gtCompanyId?: string | null;
  principalDisplayName: string | null;
}

interface ComposerSettlementAccount {
  id: number;
  uuid: string;
  title: string;
  origin: string;
  isPrimary: boolean;
  bankName: string;
  bankCode: string | null;
  accountNumber: string;
  accountName: string;
}

interface ComposerSplitProfile {
  id: number;
  uuid: string;
  name: string;
  isDefault: boolean;
  items: Array<{
    lineItemName: string;
    percentage: number;
    accountName: string;
    bankName: string;
  }>;
}

interface ComposerVacantUnit {
  id: number;
  uuid: string;
  externalUnitId?: string;
  externalPropertyId?: string;
  unitName: string;
  unitType: string;
  rentAmount: number;
  bedrooms: number;
  bathrooms: number;
  description?: string;
  images?: string[];
  settlementAccountId: number | null;
  splitProfileId: number | null;
}

interface ComposerProperty {
  id: number;
  uuid: string;
  externalSource?: 'GOOD_TENANTS';
  externalPropertyId?: string;
  name: string;
  address: string;
  area: string;
  state: string;
  country: string;
  propertyType: string;
  settlementAccountId: number | null;
  splitProfileId: number | null;
  vacantUnits: ComposerVacantUnit[];
}

interface ComposerContextData {
  policy: ComposerPolicy;
  settlementAccounts: ComposerSettlementAccount[];
  splitProfiles: ComposerSplitProfile[];
  properties: ComposerProperty[];
  documentTemplates?: AllianceDocumentTemplateOption[];
  principalDocumentTemplates?: AllianceDocumentTemplateOption[];
  principalProperties?: ComposerProperty[];
  gtSyncWarning?: string | null;
}

interface UploadedMediaItem {
  localId: string;
  previewUrl: string;
  status: 'uploading' | 'uploaded' | 'error';
  storageKey?: string;
  publicUrl?: string;
  mimeType: string;
  fileSize: number;
  error?: string;
  assetUuid?: string | null;
  propertyUuid?: string | null;
  source?: 'LIBRARY' | 'LISTING';
  label?: string | null;
}

interface MediaLibraryApiItem {
  assetUuid: string | null;
  storageKey: string;
  publicUrl: string;
  previewUrl: string;
  mimeType: string;
  fileSize: number;
  propertyUuid: string | null;
  label: string | null;
  source: 'LIBRARY' | 'LISTING';
}

interface BulkUnitDraft {
  id: string;
  title: string;
  description: string;
  intent: 'RENT' | 'SHORTLET' | 'SALE';
  price: string;
  propertyType: string;
  bedrooms: string;
  bathrooms: string;
  city: string;
  state: string;
  address: string;
  visibility: 'ALLIANCE' | 'PRIVATE';
  allowFlexibleRent: boolean;
  allowQuarterly: boolean;
  allowBiannual: boolean;
  coBrokerCommissionRate: string;
  subAgentCommissionRate: string;
  includeCommissionInTotal: boolean;
  targetPropertyUuid?: string;
  targetUnitUuid?: string;
  externalPropertyId?: string;
  externalUnitId?: string;
  externalPropertyLabel?: string;
  externalUnitName?: string;
  settlementAccountId?: number | null;
  splitProfileId?: number | null;
  packageFees: AllianceListingPackageFee[];
  documentTemplateId: number | null;
  shortletMinNights: string;
  shortletMaxGuests: string;
  shortletCheckInTime: string;
  shortletCheckOutTime: string;
  shortletHouseRules: string;
  shortletRequireHostApproval: boolean;
  shortletAmenities: string[];
  shortletCancellationPolicy: ShortletCancellationPolicy;
  shortletCautionRefundNote: string;
  titleDocumentType: string;
  media: UploadedMediaItem[];
}

interface SharedDefaults {
  intent: 'RENT' | 'SHORTLET' | 'SALE';
  city: string;
  state: string;
  address: string;
  visibility: 'ALLIANCE' | 'PRIVATE';
  coBrokerCommissionRate: string;
  subAgentCommissionRate: string;
  includeCommissionInTotal: boolean;
  settlementAccountId: number | null;
}

interface BulkJobError {
  unitIndex: number;
  title: string;
  message: string;
}

interface BulkJobState {
  jobId: string | null;
  publishImmediately: boolean;
  status: 'waiting' | 'active' | 'delayed' | 'completed' | 'failed';
  total: number;
  processed: number;
  created: number;
  failed: number;
  errors: BulkJobError[];
  submittedUnitIds: string[];
}

const MAX_BATCH_UNITS = 100;
const MAX_UNIT_PHOTOS = 10;
const MAX_GALLERY_PHOTOS = 80;
const FLEXIBLE_RENT_ENABLED = process.env.NEXT_PUBLIC_ENABLE_FLEXIBLE_RENT === 'true';

const PROPERTY_TYPE_SUGGESTIONS = [
  'Apartment',
  'Duplex',
  'Terrace',
  'Semi-Detached',
  'Detached House',
  'Studio',
  'Penthouse',
  'Bungalow',
  'Mini Flat',
  'Commercial Space',
];

function createInitialUnit(): BulkUnitDraft {
  return {
    id: 'unit-initial-1',
    title: '',
    description: '',
    intent: 'RENT',
    price: '',
    propertyType: 'Apartment',
    bedrooms: '2',
    bathrooms: '2',
    city: '',
    state: 'Lagos',
    address: '',
    visibility: 'PRIVATE',
    allowFlexibleRent: FLEXIBLE_RENT_ENABLED,
    allowQuarterly: FLEXIBLE_RENT_ENABLED,
    allowBiannual: FLEXIBLE_RENT_ENABLED,
    coBrokerCommissionRate: '',
    subAgentCommissionRate: '0',
    includeCommissionInTotal: false,
    targetPropertyUuid: undefined,
    targetUnitUuid: undefined,
    settlementAccountId: null,
    splitProfileId: null,
    packageFees: [],
    documentTemplateId: null,
    shortletMinNights: '1',
    shortletMaxGuests: '2',
    shortletCheckInTime: '2:00 PM',
    shortletCheckOutTime: '12:00 PM',
    shortletHouseRules: '',
    shortletRequireHostApproval: false,
    shortletAmenities: [],
    shortletCancellationPolicy: 'FLEXIBLE',
    shortletCautionRefundNote: '',
    titleDocumentType: '',
    media: [],
  };
}

function isUnitReady(unit: BulkUnitDraft): boolean {
  return (
    unit.title.trim().length > 0 &&
    Number(unit.price) > 0 &&
    unit.subAgentCommissionRate.trim().length > 0 &&
    Number(unit.subAgentCommissionRate) >= 0
  );
}

function formatNaira(value: string | number): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `₦${Math.round(num).toLocaleString('en-NG')}`;
}

export function UnifiedListingComposer() {
  const router = useRouter();
  const toast = useToast();

  const idCounterRef = useRef(2);
  const nextLocalId = (prefix: string) => {
    const num = idCounterRef.current++;
    return `${prefix}-${num}`;
  };

  // Context & Policy
  const [contextLoading, setContextLoading] = useState(true);
  const [context, setContext] = useState<ComposerContextData | null>(null);
  const [selectedPropertyUuid, setSelectedPropertyUuid] = useState<string>('');
  const [publishUnderPrincipal, setPublishUnderPrincipal] = useState(false);

  // Quick-Create Property Modal (Upward PM)
  const [isQuickPropOpen, setIsQuickPropOpen] = useState(false);
  const [quickPropSaving, setQuickPropSaving] = useState(false);
  const [quickPropForm, setQuickPropForm] = useState({
    name: '',
    address: '',
    area: '',
    state: 'Lagos',
    propertyType: 'Apartment',
    payoutSelection: '',
  });

  // Shared Config Modals (Progressive Disclosure: Play Store Media Gallery + Total Package)
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [railTab, setRailTab] = useState<'gallery' | 'preview'>('gallery');
  const [galleryScope, setGalleryScope] = useState<'ALL' | 'PROPERTY'>('ALL');
  const [lightboxPhoto, setLightboxPhoto] = useState<UploadedMediaItem | null>(null);
  const [isDraggingGallery, setIsDraggingGallery] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [moreTab, setMoreTab] = useState<'commissions' | 'fees' | 'location'>('commissions');
  const [showCustomAddress, setShowCustomAddress] = useState(false);
  const [showPayoutOverride, setShowPayoutOverride] = useState(false);

  // Shared Defaults & Unified Asset Library (Gallery)
  const [sharedDefaults, setSharedDefaults] = useState<SharedDefaults>({
    intent: 'RENT',
    city: '',
    state: 'Lagos',
    address: '',
    visibility: 'PRIVATE',
    coBrokerCommissionRate: '',
    subAgentCommissionRate: '0',
    includeCommissionInTotal: false,
    settlementAccountId: null,
  });
  const [galleryMedia, setGalleryMedia] = useState<UploadedMediaItem[]>([]);
  const [defaultPackageFees, setDefaultPackageFees] = useState<AllianceListingPackageFee[]>([]);
  const [defaultDocumentTemplateId, setDefaultDocumentTemplateId] = useState<number | null>(null);

  const [units, setUnits] = useState<BulkUnitDraft[]>(() => [createInitialUnit()]);
  const [activeUnitId, setActiveUnitId] = useState<string>('unit-initial-1');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [jobState, setJobState] = useState<BulkJobState | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const createEmptyUnit = (
    defaults?: Partial<SharedDefaults>,
    linkedProperty?: ComposerProperty | null,
  ): BulkUnitDraft => ({
    id: nextLocalId('unit'),
    title: '',
    description: '',
    intent: defaults?.intent ?? 'RENT',
    price: '',
    propertyType: linkedProperty?.propertyType || 'Apartment',
    bedrooms: '2',
    bathrooms: '2',
    city: linkedProperty?.area || defaults?.city || '',
    state: linkedProperty?.state || defaults?.state || 'Lagos',
    address: linkedProperty?.address || defaults?.address || '',
    visibility: defaults?.visibility ?? 'PRIVATE',
    allowFlexibleRent: FLEXIBLE_RENT_ENABLED,
    allowQuarterly: FLEXIBLE_RENT_ENABLED,
    allowBiannual: FLEXIBLE_RENT_ENABLED,
    coBrokerCommissionRate: defaults?.coBrokerCommissionRate ?? '',
    subAgentCommissionRate: defaults?.subAgentCommissionRate ?? '0',
    includeCommissionInTotal: false,
    targetPropertyUuid:
      linkedProperty?.externalSource === 'GOOD_TENANTS' ? undefined : linkedProperty?.uuid,
    targetUnitUuid: undefined,
    externalPropertyId: linkedProperty?.externalPropertyId,
    externalUnitId: undefined,
    externalPropertyLabel:
      linkedProperty?.externalSource === 'GOOD_TENANTS' ? linkedProperty.name : undefined,
    externalUnitName: undefined,
    settlementAccountId:
      linkedProperty?.settlementAccountId ?? defaults?.settlementAccountId ?? null,
    splitProfileId: linkedProperty?.splitProfileId ?? null,
    packageFees: defaultPackageFees.map((f) => ({ ...f })),
    documentTemplateId: defaultDocumentTemplateId,
    shortletMinNights: '1',
    shortletMaxGuests: '2',
    shortletCheckInTime: '2:00 PM',
    shortletCheckOutTime: '12:00 PM',
    shortletHouseRules: '',
    shortletRequireHostApproval: false,
    shortletAmenities: [],
    shortletCancellationPolicy: 'FLEXIBLE',
    shortletCautionRefundNote: '',
    titleDocumentType: '',
    media: [],
  });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [ctxRes, libRes] = await Promise.all([
          request<{ data: ComposerContextData }>('/pm/alliance/composer-context'),
          request<{ data: { items: MediaLibraryApiItem[] } }>('/pm/alliance/media-library').catch(
            () => null,
          ),
        ]);
        if (!active) return;
        const ctx = ctxRes.data;
        setContext(ctx);

        const primaryAcc =
          ctx.settlementAccounts.find((a) => a.isPrimary) || ctx.settlementAccounts[0] || null;
        if (primaryAcc) {
          setSharedDefaults((prev) => ({ ...prev, settlementAccountId: primaryAcc.id }));
          setUnits((prev) =>
            prev.map((u) =>
              u.settlementAccountId == null && u.splitProfileId == null
                ? { ...u, settlementAccountId: primaryAcc.id }
                : u,
            ),
          );
        }

        const savedItems = libRes?.data?.items || [];
        if (savedItems.length > 0) {
          setGalleryMedia(
            savedItems.map((item) => ({
              localId: nextLocalId('saved'),
              previewUrl: item.previewUrl || item.publicUrl,
              status: 'uploaded' as const,
              storageKey: item.storageKey,
              publicUrl: item.publicUrl,
              mimeType: item.mimeType,
              fileSize: item.fileSize,
              assetUuid: item.assetUuid ?? null,
              propertyUuid: item.propertyUuid ?? null,
              source: item.source,
              label: item.label ?? null,
            })),
          );
        }
      } catch (err: any) {
        if (active) {
          toast.error(err?.message || 'Could not load listing composer settings');
        }
      } finally {
        if (active) setContextLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const availableProperties = useMemo(
    () =>
      publishUnderPrincipal
        ? context?.principalProperties || []
        : context?.properties || [],
    [publishUnderPrincipal, context?.principalProperties, context?.properties],
  );

  const selectedProperty = useMemo(
    () => availableProperties.find((p) => p.uuid === selectedPropertyUuid) || null,
    [availableProperties, selectedPropertyUuid],
  );

  const activeIndex = useMemo(() => {
    const idx = units.findIndex((u) => u.id === activeUnitId);
    return idx >= 0 ? idx : 0;
  }, [units, activeUnitId]);

  const activeUnit = units[activeIndex] ?? units[0]!;
  const readyUnits = useMemo(() => units.filter(isUnitReady), [units]);
  const anyUploading = useMemo(
    () =>
      galleryMedia.some((m) => m.status === 'uploading') ||
      units.some((u) => u.media.some((m) => m.status === 'uploading')),
    [galleryMedia, units],
  );
  const importedUnitUuids = useMemo(
    () =>
      new Set(
        units
          .flatMap((u) => [
            u.targetUnitUuid,
            u.externalUnitId ? `gt-unit-${u.externalUnitId}` : undefined,
          ])
          .filter(Boolean) as string[],
      ),
    [units],
  );

  useEffect(() => {
    if (!units.some((u) => u.id === activeUnitId) && units[0]) {
      setActiveUnitId(units[0].id);
    }
  }, [units, activeUnitId]);

  // Poll BullMQ bulk job progress
  useEffect(() => {
    if (
      !jobState ||
      !jobState.jobId ||
      jobState.status === 'completed' ||
      jobState.status === 'failed'
    ) {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await request<{
          data: {
            jobId: string;
            status: BulkJobState['status'];
            total: number;
            processed: number;
            created: number;
            failed: number;
            errors: BulkJobError[];
          };
        }>(`/pm/alliance/listings/bulk/jobs/${jobState.jobId}`);

        if (cancelled) return;
        const d = res.data;
        setJobState((prev) =>
          prev
            ? {
                ...prev,
                status: d.status,
                total: d.total,
                processed: d.processed,
                created: d.created,
                failed: d.failed,
                errors: d.errors || [],
              }
            : null,
        );

        if (d.status === 'completed') {
          if (d.failed === 0) {
            toast.success(
              `${d.created} unit${d.created === 1 ? '' : 's'} ${jobState.publishImmediately ? 'published' : 'saved as drafts'}.`,
            );
          } else {
            toast.error(`${d.created} succeeded, ${d.failed} failed. Review errors below.`);
          }
        } else if (d.status === 'failed') {
          toast.error('Upload job failed. Please retry.');
        }
      } catch {
        // retry next tick
      }
    };

    const interval = setInterval(poll, 800);
    poll();
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [jobState?.jobId, jobState?.status]);

  const updateUnit = (id: string, patch: Partial<BulkUnitDraft>) => {
    setUnits((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  };

  const focusTitleInput = () => {
    requestAnimationFrame(() => titleInputRef.current?.focus());
  };

  const handleSelectProperty = (propUuid: string) => {
    setSelectedPropertyUuid(propUuid);
    setShowCustomAddress(false);
    setShowPayoutOverride(false);

    const prop = availableProperties.find((p) => p.uuid === propUuid) || null;
    const isGtProp = prop?.externalSource === 'GOOD_TENANTS';
    setUnits((prev) =>
      prev.map((u) => ({
        ...u,
        targetPropertyUuid: isGtProp ? undefined : prop?.uuid,
        targetUnitUuid: undefined,
        externalPropertyId: isGtProp ? prop?.externalPropertyId : undefined,
        externalUnitId: undefined,
        externalPropertyLabel: isGtProp ? prop?.name : undefined,
        externalUnitName: undefined,
        propertyType: prop?.propertyType || u.propertyType,
        city: prop?.area || u.city,
        state: prop?.state || u.state,
        address: prop?.address || u.address,
        settlementAccountId: prop?.settlementAccountId ?? sharedDefaults.settlementAccountId,
        splitProfileId: prop?.splitProfileId ?? null,
      })),
    );
  };

  const handleImportVacantUnit = (vacant: ComposerVacantUnit) => {
    if (!selectedProperty || importedUnitUuids.has(vacant.uuid)) return;
    const isGtProp = selectedProperty.externalSource === 'GOOD_TENANTS';
    const imported: BulkUnitDraft = {
      ...createEmptyUnit(sharedDefaults, selectedProperty),
      title: `${vacant.unitName} - ${selectedProperty.name}`,
      description: vacant.description || '',
      price: vacant.rentAmount > 0 ? String(vacant.rentAmount) : '',
      propertyType: vacant.unitType || selectedProperty.propertyType || 'Apartment',
      bedrooms: String(vacant.bedrooms ?? 2),
      bathrooms: String(vacant.bathrooms ?? 2),
      targetPropertyUuid: isGtProp ? undefined : selectedProperty.uuid,
      targetUnitUuid: isGtProp ? undefined : vacant.uuid,
      externalPropertyId: isGtProp ? selectedProperty.externalPropertyId : undefined,
      externalUnitId: isGtProp ? vacant.externalUnitId : undefined,
      externalPropertyLabel: isGtProp ? selectedProperty.name : undefined,
      externalUnitName: isGtProp ? vacant.unitName : undefined,
      settlementAccountId: vacant.settlementAccountId ?? selectedProperty.settlementAccountId,
      splitProfileId: vacant.splitProfileId ?? selectedProperty.splitProfileId,
    };

    setUnits((prev) => {
      if (
        prev.length === 1 &&
        !prev[0]!.title.trim() &&
        !prev[0]!.price.trim() &&
        prev[0]!.media.length === 0
      ) {
        return [imported];
      }
      return [...prev, imported];
    });
    setActiveUnitId(imported.id);
    toast.success(`Imported ${vacant.unitName}`);
  };

  const handleImportAllVacantUnits = () => {
    if (!selectedProperty) return;
    const toImport = selectedProperty.vacantUnits.filter((u) => !importedUnitUuids.has(u.uuid));
    if (toImport.length === 0) return;

    const isGtProp = selectedProperty.externalSource === 'GOOD_TENANTS';
    const newDrafts: BulkUnitDraft[] = toImport.map((vacant) => ({
      ...createEmptyUnit(sharedDefaults, selectedProperty),
      title: `${vacant.unitName} - ${selectedProperty.name}`,
      description: vacant.description || '',
      price: vacant.rentAmount > 0 ? String(vacant.rentAmount) : '',
      propertyType: vacant.unitType || selectedProperty.propertyType || 'Apartment',
      bedrooms: String(vacant.bedrooms ?? 2),
      bathrooms: String(vacant.bathrooms ?? 2),
      targetPropertyUuid: isGtProp ? undefined : selectedProperty.uuid,
      targetUnitUuid: isGtProp ? undefined : vacant.uuid,
      externalPropertyId: isGtProp ? selectedProperty.externalPropertyId : undefined,
      externalUnitId: isGtProp ? vacant.externalUnitId : undefined,
      externalPropertyLabel: isGtProp ? selectedProperty.name : undefined,
      externalUnitName: isGtProp ? vacant.unitName : undefined,
      settlementAccountId: vacant.settlementAccountId ?? selectedProperty.settlementAccountId,
      splitProfileId: vacant.splitProfileId ?? selectedProperty.splitProfileId,
    }));

    setUnits((prev) => {
      if (
        prev.length === 1 &&
        !prev[0]!.title.trim() &&
        !prev[0]!.price.trim() &&
        prev[0]!.media.length === 0
      ) {
        return newDrafts;
      }
      return [...prev, ...newDrafts].slice(0, MAX_BATCH_UNITS);
    });
    setActiveUnitId(newDrafts[0]!.id);
    toast.success(`Imported ${newDrafts.length} vacant unit${newDrafts.length === 1 ? '' : 's'}`);
  };

  const handleQuickCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPropForm.name.trim()) {
      toast.error('Please enter a property name');
      return;
    }

    setQuickPropSaving(true);
    try {
      let settlementAccountId: number | undefined;
      let splitProfileId: number | undefined;
      if (quickPropForm.payoutSelection.startsWith('acc:')) {
        settlementAccountId = Number(quickPropForm.payoutSelection.slice(4));
      } else if (quickPropForm.payoutSelection.startsWith('split:')) {
        splitProfileId = Number(quickPropForm.payoutSelection.slice(6));
      }

      const res = await request<{ data: ComposerProperty }>('/pm/alliance/inventory/properties', {
        method: 'POST',
        body: JSON.stringify({
          name: quickPropForm.name.trim(),
          address: quickPropForm.address.trim() || undefined,
          area: quickPropForm.area.trim() || undefined,
          state: quickPropForm.state.trim() || 'Lagos',
          propertyType: quickPropForm.propertyType.trim() || 'Apartment',
          settlementAccountId: publishUnderPrincipal ? undefined : settlementAccountId,
          splitProfileId: publishUnderPrincipal ? undefined : splitProfileId,
          ...(context?.policy?.isApprovedSubAgent ? { publishUnderPrincipal } : {}),
        }),
      });

      const created = res.data;
      setContext((prev) =>
        prev
          ? publishUnderPrincipal
            ? { ...prev, principalProperties: [created, ...(prev.principalProperties || [])] }
            : { ...prev, properties: [created, ...prev.properties] }
          : prev,
      );
      setSelectedPropertyUuid(created.uuid);
      setUnits((prev) =>
        prev.map((u) => ({
          ...u,
          targetPropertyUuid: created.uuid,
          targetUnitUuid: undefined,
          propertyType: created.propertyType || u.propertyType,
          city: created.area || u.city,
          state: created.state || u.state,
          address: created.address || u.address,
          settlementAccountId: created.settlementAccountId ?? u.settlementAccountId,
          splitProfileId: created.splitProfileId ?? null,
        })),
      );
      setIsQuickPropOpen(false);
      setQuickPropForm({
        name: '',
        address: '',
        area: '',
        state: 'Lagos',
        propertyType: 'Apartment',
        payoutSelection: '',
      });
      toast.success(`Created "${created.name}"`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create property');
    } finally {
      setQuickPropSaving(false);
    }
  };

  const addUnit = () => {
    if (units.length >= MAX_BATCH_UNITS) {
      toast.error(`You can queue up to ${MAX_BATCH_UNITS} units per batch`);
      return;
    }
    const next = createEmptyUnit(sharedDefaults, selectedProperty);
    setUnits((prev) => [...prev, next]);
    setActiveUnitId(next.id);
    focusTitleInput();
  };

  const duplicateUnit = (source: BulkUnitDraft) => {
    if (units.length >= MAX_BATCH_UNITS) {
      toast.error(`You can queue up to ${MAX_BATCH_UNITS} units per batch`);
      return;
    }
    const copy: BulkUnitDraft = {
      ...source,
      id: nextLocalId('unit'),
      title: source.title.trim() ? `${source.title.trim()} (Copy)` : '',
      targetUnitUuid: undefined,
      media: source.media.map((m) => ({ ...m, localId: nextLocalId('umedia') })),
    };
    setUnits((prev) => {
      const idx = prev.findIndex((u) => u.id === source.id);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setActiveUnitId(copy.id);
    toast.success('Unit duplicated with its details and photos');
    focusTitleInput();
  };

  const removeUnit = (id: string) => {
    if (units.length <= 1) return;
    setUnits((prev) => {
      const idx = prev.findIndex((u) => u.id === id);
      const remaining = prev.filter((u) => u.id !== id);
      if (id === activeUnitId && remaining.length > 0) {
        const nextIdx = Math.min(idx, remaining.length - 1);
        setActiveUnitId(remaining[nextIdx]!.id);
      }
      return remaining;
    });
  };

  const applyDefaultsToAll = () => {
    setUnits((prev) =>
      prev.map((u) => ({
        ...u,
        intent: sharedDefaults.intent,
        city: sharedDefaults.city.trim() || u.city,
        state: sharedDefaults.state.trim() || u.state,
        address: sharedDefaults.address.trim() || u.address,
      })),
    );
    toast.success(`Applied shared details to all ${units.length} units`);
  };

  const applySharedPackageToAllUnits = () => {
    setUnits((prev) =>
      prev.map((u) => ({
        ...u,
        packageFees: defaultPackageFees.map((f) => ({ ...f })),
        documentTemplateId: defaultDocumentTemplateId,
      })),
    );
    toast.success(`Applied package & contract to all ${units.length} units`);
    setIsPackageModalOpen(false);
  };

  // Unified Play Store–style Media Library upload: optionally attaches immediately to active unit
  const handleUploadToGallery = async (
    files: FileList | File[] | null,
    attachToActiveUnit: boolean,
  ) => {
    if (!files || files.length === 0) return;
    const remainingSlots = Math.max(0, MAX_GALLERY_PHOTOS - galleryMedia.length);
    if (remainingSlots === 0) {
      toast.error(`Media gallery supports up to ${MAX_GALLERY_PHOTOS} photos`);
      return;
    }

    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remainingSlots);

    if (imageFiles.length === 0) {
      toast.error('Please select image files (JPG, PNG, WEBP)');
      return;
    }

    const targetUnitId = activeUnit.id;
    const pendingItems: UploadedMediaItem[] = imageFiles.map((file) => ({
      localId: nextLocalId('gal'),
      previewUrl: URL.createObjectURL(file),
      status: 'uploading',
      mimeType: file.type || 'image/jpeg',
      fileSize: file.size,
    }));

    setGalleryMedia((prev) => [...prev, ...pendingItems].slice(0, MAX_GALLERY_PHOTOS));

    if (attachToActiveUnit) {
      setUnits((prev) =>
        prev.map((u) =>
          u.id === targetUnitId
            ? {
                ...u,
                media: [
                  ...u.media,
                  ...pendingItems.map((p) => ({ ...p })),
                ].slice(0, MAX_UNIT_PHOTOS),
              }
            : u,
        ),
      );
    }

    await Promise.all(
      imageFiles.map(async (file, idx) => {
        const item = pendingItems[idx]!;
        try {
          const compressed = await compressImageForUpload(file, {
            maxDimension: 2048,
            quality: 0.85,
          });

          const uploaded = await request<{
            data: {
              assetUuid?: string | null;
              storageKey: string;
              publicUrl: string;
              previewUrl?: string;
              mimeType: string;
              fileSize: number;
              propertyUuid?: string | null;
            };
          }>('/pm/alliance/listings/media/upload-temp', {
            method: 'POST',
            body: JSON.stringify({
              base64Data: compressed.base64Data,
              contentType: compressed.contentType,
              filename: compressed.filename,
              propertyUuid: selectedPropertyUuid || undefined,
              saveToLibrary: true,
            }),
          });

          const patch: Partial<UploadedMediaItem> = {
            status: 'uploaded',
            storageKey: uploaded.data.storageKey,
            publicUrl: uploaded.data.publicUrl,
            mimeType: uploaded.data.mimeType,
            fileSize: uploaded.data.fileSize,
            assetUuid: uploaded.data.assetUuid ?? null,
            propertyUuid: uploaded.data.propertyUuid ?? (selectedPropertyUuid || null),
            source: 'LIBRARY',
          };

          setGalleryMedia((prev) =>
            prev.map((m) => (m.localId === item.localId ? { ...m, ...patch } : m)),
          );
          if (attachToActiveUnit) {
            setUnits((prev) =>
              prev.map((u) =>
                u.id === targetUnitId
                  ? {
                      ...u,
                      media: u.media.map((m) => (m.localId === item.localId ? { ...m, ...patch } : m)),
                    }
                  : u,
              ),
            );
          }
        } catch (err: any) {
          const message = err?.message || 'Upload failed';
          toast.error(`Failed to upload ${file.name}: ${message}`);
          const patch: Partial<UploadedMediaItem> = { status: 'error', error: message };
          setGalleryMedia((prev) =>
            prev.map((m) => (m.localId === item.localId ? { ...m, ...patch } : m)),
          );
          if (attachToActiveUnit) {
            setUnits((prev) =>
              prev.map((u) =>
                u.id === targetUnitId
                  ? {
                      ...u,
                      media: u.media.map((m) => (m.localId === item.localId ? { ...m, ...patch } : m)),
                    }
                  : u,
              ),
            );
          }
        }
      }),
    );
  };

  const toggleGalleryPhotoOnActiveUnit = (photo: UploadedMediaItem) => {
    if (photo.status !== 'uploaded' || !photo.storageKey) return;
    setUnits((prev) =>
      prev.map((u) => {
        if (u.id !== activeUnit.id) return u;
        const exists = u.media.some((m) => m.storageKey === photo.storageKey);
        if (exists) {
          return { ...u, media: u.media.filter((m) => m.storageKey !== photo.storageKey) };
        }
        if (u.media.length >= MAX_UNIT_PHOTOS) {
          toast.error(`Each unit supports up to ${MAX_UNIT_PHOTOS} photos`);
          return u;
        }
        return {
          ...u,
          media: [...u.media, { ...photo, localId: nextLocalId('umedia') }],
        };
      }),
    );
  };

  const removeFromGallery = (photo: UploadedMediaItem) => {
    setGalleryMedia((prev) => prev.filter((m) => m.localId !== photo.localId));
    setUnits((prev) =>
      prev.map((u) => ({
        ...u,
        media: u.media.filter((m) =>
          photo.storageKey ? m.storageKey !== photo.storageKey : m.localId !== photo.localId,
        ),
      })),
    );

    if (photo.assetUuid) {
      void request(`/pm/alliance/media-library/${photo.assetUuid}`, {
        method: 'DELETE',
      }).catch((err: any) => {
        toast.error(err?.message || 'Could not delete photo from saved library');
      });
    } else if (photo.source === 'LISTING') {
      toast.info('Hidden from gallery view. Existing listings using this photo are unaffected.');
    }
  };

  const removeMediaFromUnit = (unitId: string, localId: string) => {
    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId ? { ...u, media: u.media.filter((m) => m.localId !== localId) } : u,
      ),
    );
  };

  const applyActivePhotosToAllUnits = () => {
    const readyPhotos = activeUnit.media.filter((m) => m.status === 'uploaded' && m.storageKey);
    if (readyPhotos.length === 0) return;
    setUnits((prev) =>
      prev.map((u) => {
        if (u.id === activeUnit.id) return u;
        const existing = new Set(u.media.map((m) => m.storageKey).filter(Boolean));
        const additions = readyPhotos
          .filter((p) => !existing.has(p.storageKey))
          .slice(0, Math.max(0, MAX_UNIT_PHOTOS - u.media.length))
          .map((p) => ({ ...p, localId: nextLocalId('umedia') }));
        return additions.length > 0 ? { ...u, media: [...u.media, ...additions] } : u;
      }),
    );
    toast.success(`Copied Unit #${activeIndex + 1}'s photos to all other units`);
  };

  const handleSubmit = async (publishImmediately: boolean) => {
    const validUnits = units.filter((u) => u.title.trim().length > 0);
    if (validUnits.length === 0) {
      toast.error('Please enter a title for at least one unit');
      return;
    }
    if (anyUploading) {
      toast.error('Please wait for photos to finish uploading');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        ...(context?.policy?.isApprovedSubAgent ? { publishUnderPrincipal } : {}),
        units: validUnits.map((u) => {
          const plans: ('ANNUAL' | 'BIANNUAL' | 'QUARTERLY')[] = ['ANNUAL'];
          if (u.allowFlexibleRent && u.allowBiannual) plans.push('BIANNUAL');
          if (u.allowFlexibleRent && u.allowQuarterly) plans.push('QUARTERLY');
          const isRent = u.intent === 'RENT';
          const isShared = u.visibility === 'ALLIANCE';

          return {
            title: u.title.trim(),
            description: u.description.trim() || undefined,
            sourceType: u.targetPropertyUuid ? ('LINKED_INVENTORY' as const) : ('INDEPENDENT' as const),
            targetType: 'UNIT' as const,
            targetPropertyUuid: u.targetPropertyUuid || undefined,
            targetUnitUuid: u.targetUnitUuid || undefined,
            externalPropertyId: u.externalPropertyId || undefined,
            externalUnitId: u.externalUnitId || undefined,
            externalPropertyLabel: u.externalPropertyLabel || undefined,
            externalUnitName: u.externalUnitName || undefined,
            settlementAccountId: publishUnderPrincipal ? undefined : (u.settlementAccountId ?? undefined),
            splitProfileId: publishUnderPrincipal ? undefined : (u.splitProfileId ?? undefined),
            intent: u.intent,
            visibility: u.visibility,
            currency: 'NGN',
            price: Number(u.price) || 0,
            address: u.address.trim() || undefined,
            city: u.city.trim() || undefined,
            state: u.state.trim() || undefined,
            propertyType: u.propertyType.trim() || undefined,
            bedrooms: u.bedrooms ? Number(u.bedrooms) : undefined,
            bathrooms: u.bathrooms ? Number(u.bathrooms) : undefined,
            allowFlexibleRent: isRent ? u.allowFlexibleRent : false,
            allowedPaymentPlans: isRent ? plans : ['ANNUAL'],
            coBrokerCommissionType: 'FIXED' as const,
            coBrokerCommissionRate:
              isShared && u.coBrokerCommissionRate.trim() !== ''
                ? Number(u.coBrokerCommissionRate)
                : undefined,
            subAgentCommissionRate:
              u.subAgentCommissionRate.trim() !== '' ? Number(u.subAgentCommissionRate) : 0,
            includeCommissionInTotal: false,
            packageFees: u.packageFees.filter(
              (f) => f.label.trim().length > 0 && Number(f.amount) > 0,
            ),
            documentTemplateId: u.documentTemplateId ?? undefined,
            shortletConfig:
              u.intent === 'SHORTLET'
                ? {
                    minNights: Math.max(1, Number(u.shortletMinNights) || 1),
                    maxGuests: Math.max(1, Number(u.shortletMaxGuests) || 2),
                    checkInTime: u.shortletCheckInTime.trim() || '2:00 PM',
                    checkOutTime: u.shortletCheckOutTime.trim() || '12:00 PM',
                    houseRules: u.shortletHouseRules.trim() || null,
                    requireHostApproval: u.shortletRequireHostApproval,
                    amenities: u.shortletAmenities,
                    cancellationPolicy: u.shortletCancellationPolicy,
                    cautionRefundNote: u.shortletCautionRefundNote.trim() || null,
                  }
                : null,
            titleDocumentType:
              u.intent === 'SALE' ? u.titleDocumentType.trim() || null : null,
            publishImmediately,
            media: u.media
              .filter((m) => m.status === 'uploaded' && m.storageKey && m.publicUrl)
              .map((m) => ({
                storageKey: m.storageKey!,
                publicUrl: m.publicUrl!,
                mimeType: m.mimeType,
                fileSize: m.fileSize,
              })),
          };
        }),
      };

      const res = await request<{ data: { jobId: string; total: number } }>(
        '/pm/alliance/listings/bulk',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );

      setJobState({
        jobId: res.data.jobId,
        publishImmediately,
        status: 'waiting',
        total: res.data.total,
        processed: 0,
        created: 0,
        failed: 0,
        errors: [],
        submittedUnitIds: validUnits.map((u) => u.id),
      });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit listings');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (contextLoading) {
    return (
      <div className="alliance-page" style={{ display: 'flex', justifyContent: 'center', padding: 64 }}>
        <Loader2 size={24} className="alliance-settings__spin" color="var(--forest)" />
      </div>
    );
  }

  // Live Job Progress Screen
  if (jobState) {
    const pct = jobState.total > 0 ? Math.round((jobState.processed / jobState.total) * 100) : 0;
    const isFinished = jobState.status === 'completed' || jobState.status === 'failed';

    return (
      <div className="alliance-page">
        <div className="bulk-workspace__progress-card">
          <div style={{ textAlign: 'center' }}>
            <h1 className="ds-page-title" style={{ fontSize: 22 }}>
              {isFinished
                ? jobState.failed === 0
                  ? 'All listings created'
                  : 'Finished with some errors'
                : jobState.publishImmediately
                  ? 'Publishing your listings...'
                  : 'Saving drafts...'}
            </h1>
            <p className="ds-page-sub">
              {isFinished
                ? `${jobState.created} saved, ${jobState.failed} failed.`
                : 'Processing in background queue. Each unit is saved independently.'}
            </p>
          </div>

          <div className="bulk-workspace__progress-bar-track">
            <div className="bulk-workspace__progress-bar-fill" style={{ width: `${pct}%` }} />
          </div>

          <div className="bulk-workspace__progress-stats">
            <div className="bulk-workspace__progress-stat">
              <div className="bulk-workspace__progress-stat-val">{jobState.total}</div>
              <div className="bulk-workspace__progress-stat-label">Queued</div>
            </div>
            <div className="bulk-workspace__progress-stat">
              <div className="bulk-workspace__progress-stat-val" style={{ color: 'var(--forest)' }}>
                {jobState.created}
              </div>
              <div className="bulk-workspace__progress-stat-label">Created</div>
            </div>
            <div className="bulk-workspace__progress-stat">
              <div
                className="bulk-workspace__progress-stat-val"
                style={{ color: jobState.failed > 0 ? '#dc2626' : 'var(--text-muted)' }}
              >
                {jobState.failed}
              </div>
              <div className="bulk-workspace__progress-stat-label">Failed</div>
            </div>
          </div>

          {jobState.errors.length > 0 && (
            <div className="bulk-workspace__errors-list">
              {jobState.errors.map((e, idx) => (
                <div key={idx}>
                  <strong>Unit #{e.unitIndex + 1} ({e.title}):</strong> {e.message}
                </div>
              ))}
            </div>
          )}

          {isFinished && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              {jobState.failed > 0 && (
                <button
                  type="button"
                  className="ds-neutral-btn"
                  onClick={() => setJobState(null)}
                >
                  <RotateCcw size={14} />
                  <span>Fix &amp; Retry</span>
                </button>
              )}
              <button
                type="button"
                className="ds-neutral-btn"
                onClick={() => {
                  const first = createInitialUnit();
                  setUnits([first]);
                  setActiveUnitId(first.id);
                  setJobState(null);
                }}
              >
                Create More Listings
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => router.push(publishUnderPrincipal ? '/discover' : '/listings')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <span>{publishUnderPrincipal ? 'View in Discover' : 'View My Listings'}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const policy = context?.policy;
  const settlementAccounts = context?.settlementAccounts || [];
  const splitProfiles = context?.splitProfiles || [];
  const properties = availableProperties;
  const templates = publishUnderPrincipal
    ? context?.principalDocumentTemplates || []
    : context?.documentTemplates || [];
  const canLinkActiveInventory = publishUnderPrincipal
    ? Boolean(policy?.canLinkPrincipalInventory)
    : Boolean(policy?.canLinkInventory);

  const activeSplit = splitProfiles.find((s) => s.id === activeUnit.splitProfileId) || null;
  const activeAccount =
    settlementAccounts.find((a) => a.id === activeUnit.settlementAccountId) || null;
  const payoutSummaryLabel = activeSplit
    ? `Split: ${activeSplit.name}`
    : activeAccount
      ? `${activeAccount.bankName} ••••${activeAccount.accountNumber.slice(-4)}`
      : 'Default PM payout account';

  const defaultFeesTotal = defaultPackageFees.reduce(
    (sum, f) => sum + (Number.isFinite(Number(f.amount)) && Number(f.amount) > 0 ? Number(f.amount) : 0),
    0,
  );
  const selectedTemplateName =
    templates.find((t) => t.id === defaultDocumentTemplateId)?.name || null;
  const packageSummaryParts = [
    defaultFeesTotal > 0 ? `+${formatNaira(defaultFeesTotal)} in fees` : 'No extra fees',
    selectedTemplateName || 'No contract attached',
  ];

  const uploadedGalleryCount = galleryMedia.filter((m) => m.status === 'uploaded').length;
  const activePlans: string[] = ['ANNUAL'];
  if (activeUnit.allowFlexibleRent && activeUnit.allowBiannual) activePlans.push('BIANNUAL');
  if (activeUnit.allowFlexibleRent && activeUnit.allowQuarterly) activePlans.push('QUARTERLY');
  const activeBreakdown = calculateFlexibleRentPlans(
    Number(activeUnit.price) || 0,
    'NGN',
    activePlans,
    activeUnit.allowFlexibleRent,
  );
  const hideInheritedLocation = Boolean(selectedProperty) && !showCustomAddress;
  const namedUnitsCount = units.filter((u) => u.title.trim().length > 0).length;

  const activeUnitFees = activeUnit.packageFees.filter(
    (f) => f.label.trim().length > 0 && Number.isFinite(Number(f.amount)) && Number(f.amount) > 0,
  );
  const activeBasePrice = Math.max(0, Number(activeUnit.price) || 0);
  const activeFeesTotal = activeUnitFees.reduce((sum, f) => sum + Number(f.amount), 0);
  const activeTotalPackage = activeBasePrice + activeFeesTotal;
  const activeTemplateName =
    templates.find((t) => t.id === activeUnit.documentTemplateId)?.name || null;
  const activeUnitSelectedCount = galleryMedia.filter(
    (p) => p.storageKey && activeUnit.media.some((m) => m.storageKey === p.storageKey),
  ).length;

  const propertyTypeOptions = Array.from(
    new Set([
      ...PROPERTY_TYPE_SUGGESTIONS,
      ...(activeUnit.propertyType?.trim() ? [activeUnit.propertyType.trim()] : []),
    ]),
  ).map((t) => ({ value: t, label: t }));

  const quickPropertyTypeOptions = Array.from(
    new Set([
      ...PROPERTY_TYPE_SUGGESTIONS,
      ...(quickPropForm.propertyType?.trim() ? [quickPropForm.propertyType.trim()] : []),
    ]),
  ).map((t) => ({ value: t, label: t }));

  const propertyGalleryItems = selectedPropertyUuid
    ? galleryMedia.filter((m) => m.propertyUuid === selectedPropertyUuid)
    : [];
  const effectiveGalleryScope: 'ALL' | 'PROPERTY' =
    selectedPropertyUuid && galleryScope === 'PROPERTY' ? 'PROPERTY' : 'ALL';
  const visibleGalleryMedia =
    effectiveGalleryScope === 'PROPERTY' ? propertyGalleryItems : galleryMedia;

  const renderMediaGalleryBody = (variant: 'rail' | 'modal') => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p className="ds-page-sub" style={{ margin: 0, fontSize: 12.5 }}>
        Saved to your library. Click any photo to toggle it on{' '}
        <strong>{activeUnit.title.trim() || `Unit ${activeIndex + 1}`}</strong>.
      </p>

      {selectedPropertyUuid && galleryMedia.length > 0 && (
        <div className="alliance-intent-switch" role="tablist" aria-label="Filter gallery photos">
          <button
            type="button"
            role="tab"
            aria-selected={effectiveGalleryScope === 'ALL'}
            className={`alliance-intent-switch__btn ${
              effectiveGalleryScope === 'ALL' ? 'alliance-intent-switch__btn--active' : ''
            }`}
            onClick={() => setGalleryScope('ALL')}
          >
            All photos ({galleryMedia.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveGalleryScope === 'PROPERTY'}
            className={`alliance-intent-switch__btn ${
              effectiveGalleryScope === 'PROPERTY' ? 'alliance-intent-switch__btn--active' : ''
            }`}
            onClick={() => setGalleryScope('PROPERTY')}
          >
            This property ({propertyGalleryItems.length})
          </button>
        </div>
      )}

      <label
        className={`media-gallery__dropzone ${
          isDraggingGallery ? 'media-gallery__dropzone--dragging' : ''
        }`}
        style={variant === 'rail' ? { padding: '14px 12px', fontSize: 12.5 } : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingGallery(true);
        }}
        onDragLeave={() => setIsDraggingGallery(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingGallery(false);
          void handleUploadToGallery(e.dataTransfer.files, false);
        }}
      >
        <Upload size={15} />
        <span>
          {variant === 'rail'
            ? `Upload photos (max ${MAX_GALLERY_PHOTOS})`
            : `Upload photos to gallery (up to ${MAX_GALLERY_PHOTOS} images)`}
        </span>
        <input
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            void handleUploadToGallery(e.target.files, false);
            e.target.value = '';
          }}
        />
      </label>

      {visibleGalleryMedia.length === 0 ? (
        <div
          style={{
            padding: variant === 'rail' ? '22px 10px' : '28px 16px',
            textAlign: 'center',
            fontSize: 12.5,
            color: 'var(--text-muted)',
            lineHeight: 1.5,
          }}
        >
          {effectiveGalleryScope === 'PROPERTY'
            ? 'No photos tagged to this property yet. Upload here or switch to All photos.'
            : 'No photos in your library yet. Upload exterior, living room, or kitchen photos to reuse across listings.'}
        </div>
      ) : (
        <div
          className={`media-gallery__grid ${
            variant === 'rail' ? 'media-gallery__grid--rail' : ''
          }`}
        >
          {visibleGalleryMedia.map((photo, idx) => {
            const isSelected = Boolean(
              photo.storageKey && activeUnit.media.some((m) => m.storageKey === photo.storageKey),
            );
            return (
              <div
                key={photo.localId}
                className={`media-gallery__tile ${
                  isSelected ? 'media-gallery__tile--selected' : ''
                }`}
              >
                <button
                  type="button"
                  className="media-gallery__select-btn"
                  onClick={() => toggleGalleryPhotoOnActiveUnit(photo)}
                  aria-label={
                    isSelected
                      ? `Remove gallery photo ${idx + 1} from active unit`
                      : `Add gallery photo ${idx + 1} to active unit`
                  }
                >
                  <img src={photo.previewUrl} alt={`Gallery photo ${idx + 1}`} />
                </button>
                {photo.status === 'uploading' && (
                  <div className="media-gallery__state">
                    <Loader2 size={15} className="alliance-settings__spin" />
                  </div>
                )}
                {photo.status === 'error' && (
                  <div className="media-gallery__state" style={{ color: '#dc2626' }}>
                    <AlertCircle size={15} />
                  </div>
                )}
                {isSelected && (
                  <span className="media-gallery__check" aria-hidden="true">
                    <Check size={12} />
                  </span>
                )}
                <div className="media-gallery__tile-actions">
                  <button
                    type="button"
                    className="media-gallery__action-btn"
                    onClick={() => setLightboxPhoto(photo)}
                    aria-label={`Preview gallery photo ${idx + 1}`}
                    title="Preview full size"
                  >
                    <Eye size={11} />
                  </button>
                  <button
                    type="button"
                    className="media-gallery__action-btn"
                    onClick={() => removeFromGallery(photo)}
                    aria-label={`Delete gallery photo ${idx + 1}`}
                    title="Delete photo"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {galleryMedia.length > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            paddingTop: 10,
            borderTop: '1px solid var(--border)',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {activeUnitSelectedCount} selected for Unit {activeIndex + 1}
          </span>
          {units.length > 1 && activeUnit.media.some((m) => m.status === 'uploaded') && (
            <button
              type="button"
              className="ds-text-btn"
              onClick={applyActivePhotosToAllUnits}
            >
              Apply to all units
            </button>
          )}
        </div>
      )}
    </div>
  );

  const renderUnitPreview = () => {
    const cover = activeUnit.media[0]?.previewUrl || null;
    const locationLine = [activeUnit.address, activeUnit.city, activeUnit.state]
      .filter((s) => s && s.trim().length > 0)
      .join(', ');
    const specsLine = [
      activeUnit.propertyType || 'Apartment',
      activeUnit.bedrooms ? `${activeUnit.bedrooms} bed` : null,
      activeUnit.bathrooms ? `${activeUnit.bathrooms} bath` : null,
      activeUnit.intent === 'SALE'
        ? 'For Sale'
        : activeUnit.intent === 'SHORTLET'
          ? 'Shortlet'
          : 'For Rent',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div className="composer-preview">
        <div className="composer-preview__hero">
          {cover ? (
            <>
              <img src={cover} alt={activeUnit.title || 'Listing preview'} />
              {activeUnit.media.length > 1 && (
                <span className="composer-preview__count">
                  1 / {activeUnit.media.length}
                </span>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <ImageIcon size={22} />
              <span style={{ fontSize: 12 }}>No cover photo yet</span>
            </div>
          )}
        </div>

        <div className="composer-preview__body">
          <h3 className="composer-preview__title">
            {activeUnit.title.trim() || 'Untitled unit'}
          </h3>
          {locationLine && (
            <p className="composer-preview__location">{locationLine}</p>
          )}
          <p className="composer-preview__meta">{specsLine}</p>
        </div>

        <div className="composer-preview__price">
          {activeBasePrice > 0 ? formatNaira(activeBasePrice) : '₦0'}
          <span>
            {activeUnit.intent === 'SALE'
              ? 'outright'
              : activeUnit.intent === 'SHORTLET'
                ? '/ night'
                : '/ year'}
          </span>
        </div>

        {activeUnitFees.length > 0 && (
          <div className="composer-preview__fees">
            <div className="composer-preview__fee-row">
              <span>
                {activeUnit.intent === 'SALE'
                  ? 'Asking price'
                  : activeUnit.intent === 'SHORTLET'
                    ? 'Nightly rate'
                    : 'Annual rent'}
              </span>
              <span>{formatNaira(activeBasePrice)}</span>
            </div>
            {activeUnitFees.map((fee, idx) => (
              <div key={`${fee.category}-${idx}`} className="composer-preview__fee-row">
                <span>{fee.label}</span>
                <span>{formatNaira(fee.amount)}</span>
              </div>
            ))}
            <div className="composer-preview__fee-row composer-preview__fee-row--total">
              <span>Total package</span>
              <span>{formatNaira(activeTotalPackage)}</span>
            </div>
          </div>
        )}

        {activeTemplateName && (
          <div className="composer-preview__contract">
            <FileText size={14} color="var(--text-muted)" />
            <span>Includes contract: {activeTemplateName}</span>
          </div>
        )}

        {activeUnit.description.trim() && (
          <p className="composer-preview__desc">{activeUnit.description.trim()}</p>
        )}
      </div>
    );
  };

  return (
    <div className="alliance-page composer-page">
      {/* Clean Single-Row Page Header */}
      <header className="ds-page-header ds-page-header--sticky">
        <div>
          <h1 className="ds-page-title">Create Listings</h1>
          <p className="ds-page-sub">
            Add one or multiple units. Share details and photos across units without re-uploading.
          </p>
        </div>

        <div className="ds-page-actions">
          <span className="ds-readiness">
            {readyUnits.length} of {units.length} ready
          </span>
          <button
            type="button"
            className="ds-neutral-btn composer-rail-only-fallback"
            onClick={() => setIsPreviewModalOpen(true)}
          >
            <Eye size={14} />
            <span>Preview</span>
          </button>
          <button
            type="button"
            className="ds-neutral-btn"
            disabled={isSubmitting || anyUploading || namedUnitsCount === 0}
            onClick={() => handleSubmit(false)}
          >
            Save Draft
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={isSubmitting || anyUploading || namedUnitsCount === 0}
            onClick={() => handleSubmit(true)}
            style={{ height: 36, padding: '0 18px', fontSize: 13 }}
          >
            {isSubmitting
              ? 'Publishing...'
              : units.length > 1
                ? `Publish ${namedUnitsCount || units.length} Units`
                : 'Publish'}
          </button>
        </div>
      </header>

      {/* Adaptive Layout: Left Form + Sticky Right Rail when sidebar is collapsed */}
      <div className="composer-layout">
        <div className="composer-main">
      {/* Flat Underline Unit Tabs (No nested boxes, no nested buttons) */}
      <div className="unit-tabs" role="tablist" aria-label="Units">
        {units.map((unit, idx) => {
          const isActive = unit.id === activeUnit.id;
          const ready = isUnitReady(unit);
          return (
            <div
              key={unit.id}
              className={`unit-tabs__item ${isActive ? 'unit-tabs__item--active' : ''}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                className="unit-tabs__trigger"
                onClick={() => setActiveUnitId(unit.id)}
              >
                <span className="unit-tabs__title">
                  {unit.title.trim() || `Unit ${idx + 1}`}
                </span>
                {ready && <Check size={13} className="unit-tabs__check" aria-label="Ready" />}
              </button>
              {isActive && (
                <button
                  type="button"
                  className="unit-tabs__icon-btn"
                  title="Duplicate unit"
                  aria-label={`Duplicate Unit ${idx + 1}`}
                  onClick={() => duplicateUnit(unit)}
                >
                  <Copy size={13} />
                </button>
              )}
              {units.length > 1 && (
                <button
                  type="button"
                  className="unit-tabs__icon-btn unit-tabs__icon-btn--danger"
                  title="Remove unit"
                  aria-label={`Remove Unit ${idx + 1}`}
                  onClick={() => removeUnit(unit.id)}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          className="unit-tabs__add"
          onClick={addUnit}
          disabled={units.length >= MAX_BATCH_UNITS}
        >
          <Plus size={14} />
          <span>Add unit</span>
        </button>
      </div>

      {/* Unified White Sheet with Hairline Section Dividers */}
      <div className="ds-sheet">
        {/* SECTION 1: Shared Across Units */}
        <section className="ds-section">
          <div className="ds-section__header">
            <div>
              <h2 className="ds-section__title">Shared across units</h2>
              <p className="ds-section__sub">
                Set location, photos, fees, and contract once and reuse them on every unit.
              </p>
            </div>
            {!selectedProperty && units.length > 1 && (
              <button type="button" className="ds-text-btn" onClick={applyDefaultsToAll}>
                Apply location to all {units.length} units
              </button>
            )}
          </div>

          {policy?.isApprovedSubAgent && policy.principalDisplayName && (
            <div
              className="alliance-switch-row"
              style={{
                alignItems: 'center',
                paddingBottom: 14,
                marginBottom: 14,
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div className="alliance-switch-row__title" style={{ fontWeight: 500, fontSize: 13.5 }}>
                <span>Publish under {policy.principalDisplayName}</span>
                <span
                  className="alliance-info-tip"
                  tabIndex={0}
                  aria-label="About publishing under your Principal"
                >
                  <Info size={13} />
                  <span className="alliance-info-tip__bubble">
                    When ON, {policy.principalDisplayName} owns this listing and receives rent settlement. When OFF, you publish as the owner.
                  </span>
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={publishUnderPrincipal}
                aria-label={`Publish under ${policy.principalDisplayName}`}
                className={`alliance-toggle ${publishUnderPrincipal ? 'alliance-toggle--on' : ''}`}
                onClick={() => {
                  const next = !publishUnderPrincipal;
                  setPublishUnderPrincipal(next);
                  setSelectedPropertyUuid('');
                  setDefaultDocumentTemplateId(null);
                  setUnits((prev) =>
                    prev.map((u) => ({
                      ...u,
                      targetPropertyUuid: undefined,
                      targetUnitUuid: undefined,
                      documentTemplateId: null,
                      settlementAccountId: next ? null : sharedDefaults.settlementAccountId,
                      splitProfileId: null,
                    })),
                  );
                }}
              >
                <span className="alliance-toggle__thumb" />
              </button>
            </div>
          )}

          {canLinkActiveInventory && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 240 }}>
                  <FormSelect
                    value={selectedPropertyUuid}
                    onChange={handleSelectProperty}
                    searchable
                    portalOnDesktop
                    searchPlaceholder="Search your properties..."
                    icon={<Building2 size={15} color="var(--text-muted)" />}
                    options={[
                      { value: '', label: 'Independent listing (no property linked)' },
                      ...properties.map((p) => ({
                        value: p.uuid,
                        label: `${p.name}${p.area ? ` - ${p.area}` : ''}${
                          p.vacantUnits.length > 0 ? ` (${p.vacantUnits.length} vacant)` : ''
                        }`,
                      })),
                    ]}
                  />
                </div>
                {context?.policy?.canQuickCreateProperty !== false && (
                  <button
                    type="button"
                    className="ds-neutral-btn"
                    onClick={() => setIsQuickPropOpen(true)}
                  >
                    <Plus size={14} />
                    <span>New property</span>
                  </button>
                )}
              </div>

              {context?.policy?.source === 'GOOD_TENANTS' && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {context.gtSyncWarning
                    ? context.gtSyncWarning
                    : 'Link a Good Tenants property so tenants are automatically onboarded to Good Tenants after rent payment.'}
                </div>
              )}

              {selectedProperty && (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                  <span>
                    {[selectedProperty.address, selectedProperty.area, selectedProperty.state]
                      .filter(Boolean)
                      .join(', ') || 'Location inherited'}
                  </span>
                  <span>Payout: {payoutSummaryLabel}</span>
                </div>
              )}

              {selectedProperty && selectedProperty.vacantUnits.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>
                    Import vacant:
                  </span>
                  {selectedProperty.vacantUnits.map((vu) => {
                    const alreadyAdded = importedUnitUuids.has(vu.uuid);
                    return (
                      <button
                        key={vu.uuid}
                        type="button"
                        className="ds-chip"
                        disabled={alreadyAdded}
                        onClick={() => handleImportVacantUnit(vu)}
                      >
                        {alreadyAdded ? `✓ ${vu.unitName}` : `+ ${vu.unitName}`}
                      </button>
                    );
                  })}
                  {selectedProperty.vacantUnits.some((vu) => !importedUnitUuids.has(vu.uuid)) && (
                    <button type="button" className="ds-text-btn" onClick={handleImportAllVacantUnits}>
                      Import all
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {!selectedProperty && (
            <div className="ds-grid-auto">
              <div className="ds-field">
                <label className="ds-label">City / Area</label>
                <input
                  type="text"
                  className="form-input"
                  value={sharedDefaults.city}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSharedDefaults((p) => ({ ...p, city: val }));
                    if (units.length === 1) updateUnit(activeUnit.id, { city: val });
                  }}
                  placeholder="e.g. Lekki Phase 1"
                />
              </div>
              <div className="ds-field">
                <label className="ds-label">State</label>
                <input
                  type="text"
                  className="form-input"
                  value={sharedDefaults.state}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSharedDefaults((p) => ({ ...p, state: val }));
                    if (units.length === 1) updateUnit(activeUnit.id, { state: val });
                  }}
                  placeholder="Lagos"
                />
              </div>
              <div className="ds-field">
                <label className="ds-label">Street / Estate</label>
                <input
                  type="text"
                  className="form-input"
                  value={sharedDefaults.address}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSharedDefaults((p) => ({ ...p, address: val }));
                    if (units.length === 1) updateUnit(activeUnit.id, { address: val });
                  }}
                  placeholder="Estate or street name"
                />
              </div>
            </div>
          )}

          {/* Clean Progressive-Disclosure Config Rows (no walls of nested boxes) */}
          <div className="ds-config-list">
            <div className="ds-config-row">
              <div className="ds-config-row__meta">
                <span className="ds-config-row__label">Total package &amp; contract</span>
                <span className="ds-config-row__value">{packageSummaryParts.join(' · ')}</span>
              </div>
              <button
                type="button"
                className="ds-neutral-btn"
                onClick={() => setIsPackageModalOpen(true)}
              >
                Configure
              </button>
            </div>

            <div className="ds-config-row composer-rail-only-fallback">
              <div className="ds-config-row__meta">
                <span className="ds-config-row__label">Shared media gallery</span>
                <span className="ds-config-row__value">
                  {uploadedGalleryCount === 0
                    ? 'Upload building or interior photos once to reuse across units'
                    : `${uploadedGalleryCount} photo${uploadedGalleryCount === 1 ? '' : 's'} ready to reuse`}
                </span>
              </div>
              <button
                type="button"
                className="ds-neutral-btn"
                onClick={() => setIsGalleryOpen(true)}
              >
                <ImageIcon size={14} />
                <span>Open gallery</span>
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 2: Active Unit Details */}
        <section className="ds-section">
          <div className="ds-section__header">
            <div>
              <h2 className="ds-section__title">
                {units.length > 1 ? `Unit ${activeIndex + 1} details` : 'Unit details'}
              </h2>
              <p className="ds-section__sub">
                {activeUnit.targetUnitUuid
                  ? 'Linked to an Upward PM vacant unit.'
                  : 'Required fields are marked with an asterisk.'}
              </p>
            </div>
            <button
              type="button"
              className="ds-text-btn"
              onClick={() => duplicateUnit(activeUnit)}
            >
              <Copy size={13} />
              <span>Duplicate unit</span>
            </button>
          </div>

          <div className="ds-grid-2">
            <div className="ds-field">
              <label className="ds-label">Unit Title *</label>
              <input
                ref={titleInputRef}
                type="text"
                className="form-input"
                value={activeUnit.title}
                onChange={(e) => updateUnit(activeUnit.id, { title: e.target.value })}
                placeholder={
                  selectedProperty
                    ? `e.g. Flat 2B - ${selectedProperty.name}`
                    : activeUnit.intent === 'SALE'
                      ? 'e.g. 4 Bedroom Terrace Duplex'
                      : activeUnit.intent === 'SHORTLET'
                        ? 'e.g. Cozy 2-Bed Shortlet in Lekki Phase 1'
                        : 'e.g. 2 Bedroom Serviced Flat'
                }
              />
            </div>

            <div className="ds-field">
              <label className="ds-label">
                {activeUnit.intent === 'SALE'
                  ? 'Asking Sale Price (NGN) *'
                  : activeUnit.intent === 'SHORTLET'
                    ? 'Nightly Rate (NGN) *'
                    : 'Annual Rent (NGN) *'}
              </label>
              <input
                type="number"
                min={0}
                className="form-input"
                value={activeUnit.price}
                onChange={(e) => updateUnit(activeUnit.id, { price: e.target.value })}
                placeholder={
                  activeUnit.intent === 'SALE'
                    ? '85000000'
                    : activeUnit.intent === 'SHORTLET'
                      ? '120000'
                      : '4000000'
                }
              />
              {formatNaira(activeUnit.price) && (
                <span className="ds-hint">
                  {formatNaira(activeUnit.price)}
                  {activeUnit.intent === 'RENT'
                    ? ' / year'
                    : activeUnit.intent === 'SHORTLET'
                      ? ' / night'
                      : ' outright'}
                </span>
              )}
            </div>
          </div>

          <div className="ds-grid-unit-specs">
            <div className="ds-field">
              <label className="ds-label">Listing Type</label>
              <FormSelect
                portalOnDesktop
                value={activeUnit.intent}
                onChange={(val) => {
                  const nextIntent = val as 'RENT' | 'SHORTLET' | 'SALE';
                  updateUnit(activeUnit.id, { intent: nextIntent });
                  if (units.length === 1) {
                    setSharedDefaults((p) => ({ ...p, intent: nextIntent }));
                  }
                }}
                options={[
                  { value: 'RENT', label: 'For Rent' },
                  { value: 'SHORTLET', label: 'Shortlet' },
                  { value: 'SALE', label: 'For Sale' },
                ]}
              />
            </div>
            <div className="ds-field">
              <label className="ds-label">Property Type</label>
              <FormSelect
                portalOnDesktop
                searchable
                searchPlaceholder="Search property type..."
                value={activeUnit.propertyType}
                onChange={(val) => updateUnit(activeUnit.id, { propertyType: val })}
                options={propertyTypeOptions}
              />
            </div>
            <div className="ds-field">
              <label className="ds-label">Bedrooms</label>
              <input
                type="number"
                min={0}
                className="form-input"
                value={activeUnit.bedrooms}
                onChange={(e) => updateUnit(activeUnit.id, { bedrooms: e.target.value })}
              />
            </div>
            <div className="ds-field">
              <label className="ds-label">Bathrooms</label>
              <input
                type="number"
                min={0}
                className="form-input"
                value={activeUnit.bathrooms}
                onChange={(e) => updateUnit(activeUnit.id, { bathrooms: e.target.value })}
              />
            </div>
          </div>

          {activeUnit.intent === 'SHORTLET' && (
            <div className="ds-grid-2">
              <div className="ds-field">
                <label className="ds-label">Min Nights</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  className="form-input"
                  value={activeUnit.shortletMinNights}
                  onChange={(e) =>
                    updateUnit(activeUnit.id, { shortletMinNights: e.target.value })
                  }
                />
              </div>
              <div className="ds-field">
                <label className="ds-label">Max Guests</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="form-input"
                  value={activeUnit.shortletMaxGuests}
                  onChange={(e) =>
                    updateUnit(activeUnit.id, { shortletMaxGuests: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          {activeUnit.intent === 'SALE' && (
            <div className="ds-field" style={{ maxWidth: 340 }}>
              <label className="ds-label">Title Document (optional)</label>
              <FormSelect
                portalOnDesktop
                value={activeUnit.titleDocumentType}
                onChange={(val) => updateUnit(activeUnit.id, { titleDocumentType: val })}
                placeholder="Select title document"
                options={[
                  { value: '', label: 'Not specified' },
                  { value: 'C of O', label: 'C of O' },
                  { value: "Governor's Consent", label: "Governor's Consent" },
                  { value: 'Deed of Assignment', label: 'Deed of Assignment' },
                  { value: 'Gazette', label: 'Gazette' },
                  { value: 'Excision', label: 'Excision' },
                  { value: 'Registered Survey', label: 'Registered Survey' },
                ]}
              />
            </div>
          )}

          <div className="ds-field">
            <label className="ds-label">Description</label>
            <textarea
              rows={3}
              className="form-input"
              value={activeUnit.description}
              onChange={(e) => updateUnit(activeUnit.id, { description: e.target.value })}
              placeholder="Key highlights, power supply, parking, security, amenities..."
            />
          </div>

          {/* Unit Photos Strip (Connected to Shared Media Gallery) */}
          <div className="media-strip">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label className="ds-label" style={{ margin: 0 }}>
                Photos ({activeUnit.media.length}/{MAX_UNIT_PHOTOS})
              </label>
              {units.length > 1 && activeUnit.media.some((m) => m.status === 'uploaded') && (
                <button type="button" className="ds-text-btn" onClick={applyActivePhotosToAllUnits}>
                  Apply to all units
                </button>
              )}
            </div>

            {activeUnit.media.length > 0 && (
              <div className="media-strip__grid">
                {activeUnit.media.map((m, mIdx) => (
                  <div key={m.localId} className="media-strip__item">
                    <img src={m.previewUrl} alt={`Photo ${mIdx + 1}`} />
                    {mIdx === 0 && <span className="media-strip__cover">Cover</span>}
                    {m.status === 'uploading' && (
                      <div className="media-gallery__state">
                        <Loader2 size={16} className="alliance-settings__spin" />
                      </div>
                    )}
                    {m.status === 'error' && (
                      <div className="media-gallery__state" style={{ color: '#dc2626' }}>
                        <AlertCircle size={16} />
                      </div>
                    )}
                    <button
                      type="button"
                      className="media-strip__remove"
                      onClick={() => removeMediaFromUnit(activeUnit.id, m.localId)}
                      aria-label="Remove photo from unit"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="media-strip__actions">
              <label className="media-strip__drop-inline">
                <Upload size={14} />
                <span>Upload photos</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    void handleUploadToGallery(e.target.files, true);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                className="ds-neutral-btn composer-rail-only-fallback"
                style={{ height: 38 }}
                onClick={() => setIsGalleryOpen(true)}
              >
                <ImageIcon size={14} />
                <span>
                  Choose from gallery{uploadedGalleryCount > 0 ? ` (${uploadedGalleryCount})` : ''}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* SECTION 3: Calm, Tabbed More Options */}
        <section className="ds-section">
          <button
            type="button"
            className="ds-disclosure-btn"
            aria-expanded={showMoreOptions}
            onClick={() => setShowMoreOptions((v) => !v)}
          >
            <div className="ds-disclosure-btn__left">
              <span className="ds-disclosure-btn__title">More options</span>
              <span className="ds-disclosure-btn__sub">Commissions, fees &amp; payout</span>
            </div>
            {showMoreOptions ? (
              <ChevronUp size={18} color="var(--text-muted)" />
            ) : (
              <ChevronDown size={18} color="var(--text-muted)" />
            )}
          </button>

          {showMoreOptions && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="ds-subtabs" role="tablist" aria-label="More listing options">
                <button
                  type="button"
                  role="tab"
                  aria-selected={moreTab === 'commissions'}
                  className={`ds-subtabs__btn ${
                    moreTab === 'commissions' ? 'ds-subtabs__btn--active' : ''
                  }`}
                  onClick={() => setMoreTab('commissions')}
                >
                  Commissions
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={moreTab === 'fees'}
                  className={`ds-subtabs__btn ${
                    moreTab === 'fees' ? 'ds-subtabs__btn--active' : ''
                  }`}
                  onClick={() => setMoreTab('fees')}
                >
                  Fees &amp; contract
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={moreTab === 'location'}
                  className={`ds-subtabs__btn ${
                    moreTab === 'location' ? 'ds-subtabs__btn--active' : ''
                  }`}
                  onClick={() => setMoreTab('location')}
                >
                  Address &amp; payout
                </button>
              </div>

              {moreTab === 'commissions' && (
                <ListingSharingCommissionSection
                  visibility={activeUnit.visibility}
                  onVisibilityChange={(next) => updateUnit(activeUnit.id, { visibility: next })}
                  coBrokerCommissionRate={activeUnit.coBrokerCommissionRate}
                  onCoBrokerRateChange={(next) =>
                    updateUnit(activeUnit.id, { coBrokerCommissionRate: next })
                  }
                  subAgentCommissionRate={activeUnit.subAgentCommissionRate}
                  onSubAgentRateChange={(next) =>
                    updateUnit(activeUnit.id, { subAgentCommissionRate: next })
                  }
                  price={Number(activeUnit.price) || 0}
                  intent={activeUnit.intent}
                  isSubAgent={Boolean(policy?.isApprovedSubAgent)}
                  hideSubAgentFee={Boolean(policy?.isApprovedSubAgent)}
                  principalName={policy?.principalDisplayName}
                />
              )}

              {moreTab === 'fees' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <ListingPackageFeesSection
                    hideHeader
                    intent={activeUnit.intent}
                    basePrice={Number(activeUnit.price) || 0}
                    currency="NGN"
                    packageFees={activeUnit.packageFees}
                    onPackageFeesChange={(next) => updateUnit(activeUnit.id, { packageFees: next })}
                    documentTemplateId={activeUnit.documentTemplateId}
                    onDocumentTemplateIdChange={(next) =>
                      updateUnit(activeUnit.id, { documentTemplateId: next })
                    }
                    documentTemplates={templates}
                  />
                  {activeUnit.intent === 'SHORTLET' && (
                    <ShortletDetailsFields
                      value={{
                        checkInTime: activeUnit.shortletCheckInTime,
                        checkOutTime: activeUnit.shortletCheckOutTime,
                        houseRules: activeUnit.shortletHouseRules,
                        requireHostApproval: activeUnit.shortletRequireHostApproval,
                        amenities: activeUnit.shortletAmenities,
                        cancellationPolicy: activeUnit.shortletCancellationPolicy,
                        cautionRefundNote: activeUnit.shortletCautionRefundNote,
                      }}
                      onChange={(patch) => {
                        const next: Partial<BulkUnitDraft> = {};
                        if (patch.checkInTime !== undefined) next.shortletCheckInTime = patch.checkInTime;
                        if (patch.checkOutTime !== undefined) next.shortletCheckOutTime = patch.checkOutTime;
                        if (patch.houseRules !== undefined) next.shortletHouseRules = patch.houseRules;
                        if (patch.requireHostApproval !== undefined)
                          next.shortletRequireHostApproval = patch.requireHostApproval;
                        if (patch.amenities !== undefined) next.shortletAmenities = patch.amenities;
                        if (patch.cancellationPolicy !== undefined)
                          next.shortletCancellationPolicy = patch.cancellationPolicy;
                        if (patch.cautionRefundNote !== undefined)
                          next.shortletCautionRefundNote = patch.cautionRefundNote;
                        updateUnit(activeUnit.id, next);
                      }}
                    />
                  )}
                </div>
              )}

              {moreTab === 'location' && (
                <div className="ds-kv-list">
                  {/* Address Row */}
                  <div className="ds-kv-row">
                    <span className="ds-kv-row__key">Address</span>
                    <span className="ds-kv-row__val">
                      {[activeUnit.address, activeUnit.city, activeUnit.state]
                        .filter(Boolean)
                        .join(', ') ||
                        selectedProperty?.name ||
                        'Not set'}
                    </span>
                    <button
                      type="button"
                      className="ds-text-btn"
                      onClick={() => setShowCustomAddress((v) => !v)}
                    >
                      {hideInheritedLocation ? 'Edit' : showCustomAddress ? 'Done' : 'Edit'}
                    </button>
                  </div>
                  {!hideInheritedLocation && (
                    <div className="ds-grid-auto" style={{ paddingBottom: 14 }}>
                      <div className="ds-field">
                        <label className="ds-label">City / Area</label>
                        <input
                          type="text"
                          className="form-input"
                          value={activeUnit.city}
                          onChange={(e) => updateUnit(activeUnit.id, { city: e.target.value })}
                        />
                      </div>
                      <div className="ds-field">
                        <label className="ds-label">State</label>
                        <input
                          type="text"
                          className="form-input"
                          value={activeUnit.state}
                          onChange={(e) => updateUnit(activeUnit.id, { state: e.target.value })}
                        />
                      </div>
                      <div className="ds-field">
                        <label className="ds-label">Street / Estate</label>
                        <input
                          type="text"
                          className="form-input"
                          value={activeUnit.address}
                          onChange={(e) => updateUnit(activeUnit.id, { address: e.target.value })}
                        />
                      </div>
                    </div>
                  )}

                  {/* Payout Row */}
                  {publishUnderPrincipal ? (
                    <div className="ds-kv-row">
                      <span className="ds-kv-row__key">Payout</span>
                      <span className="ds-kv-row__val">
                        Settled to {policy?.principalDisplayName || 'your Principal'}
                      </span>
                    </div>
                  ) : settlementAccounts.length > 0 ? (
                    <>
                      <div className="ds-kv-row">
                        <span className="ds-kv-row__key">Payout</span>
                        <span className="ds-kv-row__val">{payoutSummaryLabel}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <button
                            type="button"
                            className="ds-text-btn"
                            onClick={() => setShowPayoutOverride((v) => !v)}
                          >
                            {showPayoutOverride ? 'Done' : 'Change'}
                          </button>
                          <Link href="/settings" className="ds-text-btn">
                            Manage
                          </Link>
                        </div>
                      </div>
                      {showPayoutOverride && (
                        <div style={{ paddingBottom: 14, maxWidth: 420 }}>
                          <FormSelect
                            portalOnDesktop
                            value={
                              activeUnit.splitProfileId
                                ? `split:${activeUnit.splitProfileId}`
                                : activeUnit.settlementAccountId
                                  ? `acc:${activeUnit.settlementAccountId}`
                                  : ''
                            }
                            onChange={(val) => {
                              if (val.startsWith('split:')) {
                                updateUnit(activeUnit.id, {
                                  splitProfileId: Number(val.slice(6)),
                                  settlementAccountId: null,
                                });
                              } else if (val.startsWith('acc:')) {
                                updateUnit(activeUnit.id, {
                                  settlementAccountId: Number(val.slice(4)),
                                  splitProfileId: null,
                                });
                              } else if (selectedProperty) {
                                updateUnit(activeUnit.id, {
                                  settlementAccountId: selectedProperty.settlementAccountId,
                                  splitProfileId: selectedProperty.splitProfileId,
                                });
                              }
                            }}
                            options={[
                              ...(selectedProperty
                                ? [{ value: '', label: `Inherit from ${selectedProperty.name}` }]
                                : []),
                              ...splitProfiles.map((sp) => ({
                                value: `split:${sp.id}`,
                                label: `Split: ${sp.name}`,
                              })),
                              ...settlementAccounts.map((acc) => ({
                                value: `acc:${acc.id}`,
                                label: `${acc.title} - ${acc.bankName} (••••${acc.accountNumber.slice(-4)})`,
                              })),
                            ]}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="ds-kv-row">
                      <span className="ds-kv-row__key">Payout</span>
                      <span className="ds-kv-row__val" style={{ color: 'var(--text-muted)' }}>
                        No payout account yet
                      </span>
                      <Link href="/settings" className="ds-text-btn">
                        Add account
                      </Link>
                    </div>
                  )}

                  {/* Flexible Rent (only when enabled) */}
                  {FLEXIBLE_RENT_ENABLED && activeUnit.intent === 'RENT' && (
                    <div className="ds-kv-row" style={{ flexWrap: 'wrap' }}>
                      <span className="ds-kv-row__key">Rent plans</span>
                      <div style={{ flex: 1, display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={activeUnit.allowFlexibleRent}
                            onChange={(e) =>
                              updateUnit(activeUnit.id, { allowFlexibleRent: e.target.checked })
                            }
                          />
                          <span>Flexible rent</span>
                        </label>
                        {activeUnit.allowFlexibleRent && (
                          <>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <input
                                type="checkbox"
                                checked={activeUnit.allowQuarterly}
                                onChange={(e) =>
                                  updateUnit(activeUnit.id, { allowQuarterly: e.target.checked })
                                }
                              />
                              Quarterly
                            </label>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <input
                                type="checkbox"
                                checked={activeUnit.allowBiannual}
                                onChange={(e) =>
                                  updateUnit(activeUnit.id, { allowBiannual: e.target.checked })
                                }
                              />
                              Biannual
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Pagination Footer only when managing multiple units */}
        {units.length > 1 && (
          <div className="ds-sheet__footer">
            <button
              type="button"
              className="ds-neutral-btn"
              disabled={activeIndex === 0}
              onClick={() => {
                const prev = units[activeIndex - 1];
                if (prev) setActiveUnitId(prev.id);
              }}
            >
              <ChevronLeft size={15} />
              <span>Previous unit</span>
            </button>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Unit {activeIndex + 1} of {units.length}
            </span>
            <button
              type="button"
              className="ds-neutral-btn"
              disabled={activeIndex >= units.length - 1}
              onClick={() => {
                const next = units[activeIndex + 1];
                if (next) setActiveUnitId(next.id);
              }}
            >
              <span>Next unit</span>
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>
        </div>

        {/* Sticky Right Rail (auto-visible when sidebar is collapsed) */}
        <aside className="composer-rail" aria-label="Media gallery and live preview">
          <div className="ds-sheet" style={{ overflow: 'hidden' }}>
            <div className="composer-rail__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={railTab === 'gallery'}
                className={`composer-rail__tab ${
                  railTab === 'gallery' ? 'composer-rail__tab--active' : ''
                }`}
                onClick={() => setRailTab('gallery')}
              >
                <ImageIcon size={14} />
                <span>Gallery ({uploadedGalleryCount})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={railTab === 'preview'}
                className={`composer-rail__tab ${
                  railTab === 'preview' ? 'composer-rail__tab--active' : ''
                }`}
                onClick={() => setRailTab('preview')}
              >
                <Eye size={14} />
                <span>Preview</span>
              </button>
            </div>

            <div className="composer-rail__body">
              {railTab === 'gallery' ? renderMediaGalleryBody('rail') : renderUnitPreview()}
            </div>
          </div>
        </aside>
      </div>

      {/* Fallback Media Gallery Modal (used when sidebar is open / rail hidden) */}
      <Modal
        isOpen={isGalleryOpen}
        onClose={() => setIsGalleryOpen(false)}
        title="Media gallery"
        maxWidth="720px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {renderMediaGalleryBody('modal')}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setIsGalleryOpen(false)}
              style={{ height: 36, padding: '0 18px', fontSize: 13 }}
            >
              Done
            </button>
          </div>
        </div>
      </Modal>

      {/* Fallback Live Preview Modal (used when sidebar is open / rail hidden) */}
      <Modal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        title="Listing preview"
        maxWidth="520px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {renderUnitPreview()}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="ds-neutral-btn"
              onClick={() => setIsPreviewModalOpen(false)}
            >
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* Full-Size Photo Lightbox Preview Modal */}
      <Modal
        isOpen={Boolean(lightboxPhoto)}
        onClose={() => setLightboxPhoto(null)}
        title="Photo preview"
        maxWidth="760px"
      >
        {lightboxPhoto && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                borderRadius: 10,
                overflow: 'hidden',
                background: 'var(--ivory-dim)',
                border: '1px solid var(--border)',
                maxHeight: '65vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <img
                src={lightboxPhoto.previewUrl}
                alt="Full size preview"
                style={{ width: '100%', maxHeight: '65vh', objectFit: 'contain', display: 'block' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="ds-neutral-btn"
                onClick={() => {
                  removeFromGallery(lightboxPhoto);
                  setLightboxPhoto(null);
                }}
                style={{ color: '#dc2626' }}
              >
                <Trash2 size={14} />
                <span>Delete from gallery</span>
              </button>
              <div style={{ display: 'flex', gap: 10 }}>
                {lightboxPhoto.status === 'uploaded' && lightboxPhoto.storageKey && (
                  <button
                    type="button"
                    className="btn btn--primary"
                    style={{ height: 36, padding: '0 16px', fontSize: 13 }}
                    onClick={() => {
                      toggleGalleryPhotoOnActiveUnit(lightboxPhoto);
                      setLightboxPhoto(null);
                    }}
                  >
                    {activeUnit.media.some((m) => m.storageKey === lightboxPhoto.storageKey)
                      ? `Remove from Unit ${activeIndex + 1}`
                      : `Attach to Unit ${activeIndex + 1}`}
                  </button>
                )}
                <button
                  type="button"
                  className="ds-neutral-btn"
                  onClick={() => setLightboxPhoto(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Default Total Package & Contract Modal */}
      <Modal
        isOpen={isPackageModalOpen}
        onClose={() => setIsPackageModalOpen(false)}
        title="Default package & contract"
        maxWidth="620px"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <ListingPackageFeesSection
            basePrice={Number(activeUnit.price) || 0}
            currency="NGN"
            packageFees={defaultPackageFees}
            onPackageFeesChange={setDefaultPackageFees}
            documentTemplateId={defaultDocumentTemplateId}
            onDocumentTemplateIdChange={setDefaultDocumentTemplateId}
            documentTemplates={templates}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <button
              type="button"
              className="ds-neutral-btn"
              onClick={() => setIsPackageModalOpen(false)}
            >
              Done
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={applySharedPackageToAllUnits}
              style={{ height: 36, padding: '0 16px', fontSize: 13 }}
            >
              Apply to all {units.length} unit{units.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Quick-Create Canonical Upward PM Property Modal */}
      <Modal
        isOpen={isQuickPropOpen}
        onClose={() => !quickPropSaving && setIsQuickPropOpen(false)}
        title="New property"
      >
        <form onSubmit={handleQuickCreateProperty} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p className="ds-page-sub" style={{ margin: 0 }}>
            Saves to your Upward PM portfolio so all units stay linked cleanly.
          </p>
          <div className="ds-field">
            <label className="ds-label">Property Name *</label>
            <input
              type="text"
              className="form-input"
              required
              value={quickPropForm.name}
              onChange={(e) => setQuickPropForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Admiralty Court"
            />
          </div>
          <div className="ds-grid-equal">
            <div className="ds-field">
              <label className="ds-label">City / Area</label>
              <input
                type="text"
                className="form-input"
                value={quickPropForm.area}
                onChange={(e) => setQuickPropForm((p) => ({ ...p, area: e.target.value }))}
                placeholder="e.g. Lekki Phase 1"
              />
            </div>
            <div className="ds-field">
              <label className="ds-label">State</label>
              <input
                type="text"
                className="form-input"
                value={quickPropForm.state}
                onChange={(e) => setQuickPropForm((p) => ({ ...p, state: e.target.value }))}
              />
            </div>
          </div>
          <div className="ds-field">
            <label className="ds-label">Street Address</label>
            <input
              type="text"
              className="form-input"
              value={quickPropForm.address}
              onChange={(e) => setQuickPropForm((p) => ({ ...p, address: e.target.value }))}
              placeholder="e.g. 14 Admiralty Way"
            />
          </div>
          <div className={publishUnderPrincipal ? undefined : 'ds-grid-equal'}>
            <div className="ds-field">
              <label className="ds-label">Property Type</label>
              <FormSelect
                portalOnDesktop
                searchable
                searchPlaceholder="Search property type..."
                value={quickPropForm.propertyType}
                onChange={(val) => setQuickPropForm((p) => ({ ...p, propertyType: val }))}
                options={quickPropertyTypeOptions}
              />
            </div>
            {!publishUnderPrincipal && (
              <div className="ds-field">
                <label className="ds-label">Default Payout</label>
                <FormSelect
                  portalOnDesktop
                  value={quickPropForm.payoutSelection}
                  onChange={(val) => setQuickPropForm((p) => ({ ...p, payoutSelection: val }))}
                  options={[
                    { value: '', label: 'Default PM account' },
                    ...splitProfiles.map((sp) => ({
                      value: `split:${sp.id}`,
                      label: `Split: ${sp.name}`,
                    })),
                    ...settlementAccounts.map((acc) => ({
                      value: `acc:${acc.id}`,
                      label: `${acc.title} (••••${acc.accountNumber.slice(-4)})`,
                    })),
                  ]}
                />
              </div>
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button
              type="button"
              className="ds-neutral-btn"
              disabled={quickPropSaving}
              onClick={() => setIsQuickPropOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={quickPropSaving}
              style={{ height: 36, padding: '0 16px', fontSize: 13 }}
            >
              {quickPropSaving ? 'Creating...' : 'Create & Select'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
