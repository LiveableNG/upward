'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Info,
  X,
  Layers,
  Copy,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  SlidersHorizontal,
  ArrowRight,
  RotateCcw,
  Tag,
  Home,
  Building2,
  ShieldCheck,
  Landmark,
  Compass,
  MapPin,
  Check,
  FileText,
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
import type { AllianceListingPackageFee } from '@/features/alliance/types/alliance.types';

interface ComposerPolicy {
  source: 'UPWARD_PM' | 'GOOD_TENANTS' | 'ALLIANCE_DIRECT';
  verificationStatus: string;
  isVerifiedPrincipal: boolean;
  isSupervisedSubAgent: boolean;
  canPublish: boolean;
  canLinkInventory: boolean;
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
  unitName: string;
  unitType: string;
  rentAmount: number;
  bedrooms: number;
  bathrooms: number;
  settlementAccountId: number | null;
  splitProfileId: number | null;
}

interface ComposerProperty {
  id: number;
  uuid: string;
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
}

interface BulkUnitDraft {
  id: string;
  title: string;
  description: string;
  intent: 'RENT' | 'SALE';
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
  settlementAccountId?: number | null;
  splitProfileId?: number | null;
  packageFees: AllianceListingPackageFee[];
  documentTemplateId: number | null;
  media: UploadedMediaItem[];
}

interface SharedDefaults {
  intent: 'RENT' | 'SALE';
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

function createEmptyUnit(
  defaults?: Partial<SharedDefaults>,
  linkedProperty?: ComposerProperty | null,
  sharedExtras?: {
    packageFees?: AllianceListingPackageFee[];
    documentTemplateId?: number | null;
    sharedMedia?: UploadedMediaItem[];
  },
): BulkUnitDraft {
  const inheritedMedia = (sharedExtras?.sharedMedia || [])
    .filter((m) => m.status === 'uploaded' && m.storageKey)
    .slice(0, 10)
    .map((m) => ({
      ...m,
      localId: `shared-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    }));

  return {
    id: `unit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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
    includeCommissionInTotal: defaults?.includeCommissionInTotal ?? false,
    targetPropertyUuid: linkedProperty?.uuid,
    targetUnitUuid: undefined,
    settlementAccountId:
      linkedProperty?.settlementAccountId ?? defaults?.settlementAccountId ?? null,
    splitProfileId: linkedProperty?.splitProfileId ?? null,
    packageFees: (sharedExtras?.packageFees || []).map((f) => ({ ...f })),
    documentTemplateId: sharedExtras?.documentTemplateId ?? null,
    media: inheritedMedia,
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

  // Role & Inventory Composer Context
  const [contextLoading, setContextLoading] = useState(true);
  const [context, setContext] = useState<ComposerContextData | null>(null);
  const [selectedPropertyUuid, setSelectedPropertyUuid] = useState<string>('');
  const [showCustomAddress, setShowCustomAddress] = useState(false);
  const [showPayoutOverride, setShowPayoutOverride] = useState(false);

  // Quick-Create Property Modal (Upward PM)
  const [isQuickPropOpen, setIsQuickPropOpen] = useState(false);
  const [quickPropSaving, setQuickPropSaving] = useState(false);
  const [quickPropForm, setQuickPropForm] = useState({
    name: '',
    address: '',
    area: '',
    state: 'Lagos',
    propertyType: 'Apartment',
    payoutSelection: '', // "acc:<id>" | "split:<id>" | ""
  });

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
  const [showDefaults, setShowDefaults] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Reusable Building / Shared Photo Library & Default Total Package (Phase 3)
  const [sharedMedia, setSharedMedia] = useState<UploadedMediaItem[]>([]);
  const [isDraggingSharedMedia, setIsDraggingSharedMedia] = useState(false);
  const [defaultPackageFees, setDefaultPackageFees] = useState<AllianceListingPackageFee[]>([]);
  const [defaultDocumentTemplateId, setDefaultDocumentTemplateId] = useState<number | null>(null);

  const [units, setUnits] = useState<BulkUnitDraft[]>(() => [createEmptyUnit()]);
  const [activeUnitId, setActiveUnitId] = useState<string>(() => units[0]!.id);
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [jobState, setJobState] = useState<BulkJobState | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const activeQueueItemRef = useRef<HTMLDivElement | null>(null);

  // Load role-aware composer context on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await request<{ data: ComposerContextData }>('/pm/alliance/composer-context');
        if (!active) return;
        const ctx = res.data;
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

  const selectedProperty = useMemo(
    () => context?.properties.find((p) => p.uuid === selectedPropertyUuid) || null,
    [context?.properties, selectedPropertyUuid],
  );

  const activeIndex = useMemo(() => {
    const idx = units.findIndex((u) => u.id === activeUnitId);
    return idx >= 0 ? idx : 0;
  }, [units, activeUnitId]);

  const activeUnit = units[activeIndex] ?? units[0]!;

  const readyUnits = useMemo(() => units.filter(isUnitReady), [units]);
  const anyUploading = useMemo(
    () =>
      sharedMedia.some((m) => m.status === 'uploading') ||
      units.some((u) => u.media.some((m) => m.status === 'uploading')),
    [sharedMedia, units],
  );
  const totalUploadedPhotos = useMemo(
    () =>
      units.reduce(
        (sum, u) => sum + u.media.filter((m) => m.status === 'uploaded').length,
        0,
      ),
    [units],
  );

  const importedUnitUuids = useMemo(
    () => new Set(units.map((u) => u.targetUnitUuid).filter(Boolean) as string[]),
    [units],
  );

  useEffect(() => {
    if (!units.some((u) => u.id === activeUnitId) && units[0]) {
      setActiveUnitId(units[0].id);
    }
  }, [units, activeUnitId]);

  useEffect(() => {
    activeQueueItemRef.current?.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [activeUnitId]);

  // Poll Redis BullMQ job progress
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
              `${d.created} unit${d.created === 1 ? '' : 's'} ${jobState.publishImmediately ? 'published' : 'saved as drafts'}!`,
            );
          } else {
            toast.error(`${d.created} succeeded, ${d.failed} failed. Review errors below.`);
          }
        } else if (d.status === 'failed') {
          toast.error('Upload job failed. Please retry.');
        }
      } catch {
        // Retry on next poll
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
    requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  };

  // Selecting an Upward PM Property binds inherited location & payout to units cleanly
  const handleSelectProperty = (propUuid: string) => {
    setSelectedPropertyUuid(propUuid);
    setShowCustomAddress(false);
    setShowPayoutOverride(false);

    const prop = context?.properties.find((p) => p.uuid === propUuid) || null;
    setUnits((prev) =>
      prev.map((u) => ({
        ...u,
        targetPropertyUuid: prop?.uuid,
        targetUnitUuid: undefined,
        propertyType: prop?.propertyType || u.propertyType,
        city: prop?.area || u.city,
        state: prop?.state || u.state,
        address: prop?.address || u.address,
        settlementAccountId: prop?.settlementAccountId ?? sharedDefaults.settlementAccountId,
        splitProfileId: prop?.splitProfileId ?? null,
      })),
    );
  };

  // 1-click import of a canonical vacant unit from the selected Upward PM property
  const handleImportVacantUnit = (vacant: ComposerVacantUnit) => {
    if (!selectedProperty || importedUnitUuids.has(vacant.uuid)) return;
    const imported: BulkUnitDraft = {
      ...createEmptyUnit(sharedDefaults, selectedProperty, {
        packageFees: defaultPackageFees,
        documentTemplateId: defaultDocumentTemplateId,
        sharedMedia,
      }),
      title: `${vacant.unitName} - ${selectedProperty.name}`,
      price: vacant.rentAmount > 0 ? String(vacant.rentAmount) : '',
      propertyType: vacant.unitType || selectedProperty.propertyType || 'Apartment',
      bedrooms: String(vacant.bedrooms ?? 2),
      bathrooms: String(vacant.bathrooms ?? 2),
      targetPropertyUuid: selectedProperty.uuid,
      targetUnitUuid: vacant.uuid,
      settlementAccountId: vacant.settlementAccountId ?? selectedProperty.settlementAccountId,
      splitProfileId: vacant.splitProfileId ?? selectedProperty.splitProfileId,
    };

    // Replace the initial empty placeholder unit if it hasn't been touched yet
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

    const newDrafts: BulkUnitDraft[] = toImport.map((vacant) => ({
      ...createEmptyUnit(sharedDefaults, selectedProperty, {
        packageFees: defaultPackageFees,
        documentTemplateId: defaultDocumentTemplateId,
        sharedMedia,
      }),
      title: `${vacant.unitName} - ${selectedProperty.name}`,
      price: vacant.rentAmount > 0 ? String(vacant.rentAmount) : '',
      propertyType: vacant.unitType || selectedProperty.propertyType || 'Apartment',
      bedrooms: String(vacant.bedrooms ?? 2),
      bathrooms: String(vacant.bathrooms ?? 2),
      targetPropertyUuid: selectedProperty.uuid,
      targetUnitUuid: vacant.uuid,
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
          settlementAccountId,
          splitProfileId,
        }),
      });

      const created = res.data;
      setContext((prev) =>
        prev ? { ...prev, properties: [created, ...prev.properties] } : prev,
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
      toast.success(`Created "${created.name}" and linked it to this workspace`);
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
    const next = createEmptyUnit(sharedDefaults, selectedProperty, {
      packageFees: defaultPackageFees,
      documentTemplateId: defaultDocumentTemplateId,
      sharedMedia,
    });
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
      id: `unit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: source.title.trim() ? `${source.title.trim()} (Copy)` : '',
      targetUnitUuid: undefined, // New canonical unit
      media: [],
    };
    setUnits((prev) => {
      const idx = prev.findIndex((u) => u.id === source.id);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setActiveUnitId(copy.id);
    toast.success('Unit details duplicated. Update title and photos.');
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
        visibility: sharedDefaults.visibility,
        coBrokerCommissionRate:
          sharedDefaults.coBrokerCommissionRate !== ''
            ? sharedDefaults.coBrokerCommissionRate
            : u.coBrokerCommissionRate,
        subAgentCommissionRate:
          sharedDefaults.subAgentCommissionRate !== ''
            ? sharedDefaults.subAgentCommissionRate
            : u.subAgentCommissionRate,
        includeCommissionInTotal: sharedDefaults.includeCommissionInTotal,
        settlementAccountId: sharedDefaults.settlementAccountId ?? u.settlementAccountId,
      })),
    );
    toast.success(`Applied defaults to all ${units.length} unit${units.length === 1 ? '' : 's'}`);
  };

  const handleSelectFiles = async (unitId: string, files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 10);

    if (imageFiles.length === 0) {
      toast.error('Please select image files (JPG, PNG, WEBP)');
      return;
    }

    const pendingItems: UploadedMediaItem[] = imageFiles.map((file, idx) => ({
      localId: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      previewUrl: URL.createObjectURL(file),
      status: 'uploading',
      mimeType: file.type || 'image/jpeg',
      fileSize: file.size,
    }));

    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId ? { ...u, media: [...u.media, ...pendingItems].slice(0, 10) } : u,
      ),
    );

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
              storageKey: string;
              publicUrl: string;
              mimeType: string;
              fileSize: number;
            };
          }>('/pm/alliance/listings/media/upload-temp', {
            method: 'POST',
            body: JSON.stringify({
              base64Data: compressed.base64Data,
              contentType: compressed.contentType,
              filename: compressed.filename,
            }),
          });

          setUnits((prev) =>
            prev.map((u) =>
              u.id === unitId
                ? {
                    ...u,
                    media: u.media.map((m) =>
                      m.localId === item.localId
                        ? {
                            ...m,
                            status: 'uploaded',
                            storageKey: uploaded.data.storageKey,
                            publicUrl: uploaded.data.publicUrl,
                            mimeType: uploaded.data.mimeType,
                            fileSize: uploaded.data.fileSize,
                          }
                        : m,
                    ),
                  }
                : u,
            ),
          );
        } catch (err: any) {
          const message = err?.message || 'Upload failed';
          toast.error(`Failed to upload ${file.name}: ${message}`);
          setUnits((prev) =>
            prev.map((u) =>
              u.id === unitId
                ? {
                    ...u,
                    media: u.media.map((m) =>
                      m.localId === item.localId
                        ? { ...m, status: 'error', error: message }
                        : m,
                    ),
                  }
                : u,
            ),
          );
        }
      }),
    );
  };

  const removeMedia = (unitId: string, localId: string) => {
    setUnits((prev) =>
      prev.map((u) =>
        u.id === unitId ? { ...u, media: u.media.filter((m) => m.localId !== localId) } : u,
      ),
    );
  };

  const handleSelectSharedFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const remainingSlots = Math.max(0, 20 - sharedMedia.length);
    if (remainingSlots === 0) {
      toast.error('Shared photo library supports up to 20 images');
      return;
    }
    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remainingSlots);

    if (imageFiles.length === 0) {
      toast.error('Please select image files (JPG, PNG, WEBP)');
      return;
    }

    const pendingItems: UploadedMediaItem[] = imageFiles.map((file, idx) => ({
      localId: `slib-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      previewUrl: URL.createObjectURL(file),
      status: 'uploading',
      mimeType: file.type || 'image/jpeg',
      fileSize: file.size,
    }));

    setSharedMedia((prev) => [...prev, ...pendingItems].slice(0, 20));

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
              storageKey: string;
              publicUrl: string;
              mimeType: string;
              fileSize: number;
            };
          }>('/pm/alliance/listings/media/upload-temp', {
            method: 'POST',
            body: JSON.stringify({
              base64Data: compressed.base64Data,
              contentType: compressed.contentType,
              filename: compressed.filename,
            }),
          });

          setSharedMedia((prev) =>
            prev.map((m) =>
              m.localId === item.localId
                ? {
                    ...m,
                    status: 'uploaded',
                    storageKey: uploaded.data.storageKey,
                    publicUrl: uploaded.data.publicUrl,
                    mimeType: uploaded.data.mimeType,
                    fileSize: uploaded.data.fileSize,
                  }
                : m,
            ),
          );
        } catch (err: any) {
          const message = err?.message || 'Upload failed';
          toast.error(`Failed to upload ${file.name}: ${message}`);
          setSharedMedia((prev) =>
            prev.map((m) =>
              m.localId === item.localId
                ? { ...m, status: 'error', error: message }
                : m,
            ),
          );
        }
      }),
    );
  };

  const removeSharedMedia = (localId: string) => {
    const target = sharedMedia.find((m) => m.localId === localId);
    setSharedMedia((prev) => prev.filter((m) => m.localId !== localId));
    if (target?.storageKey) {
      setUnits((prev) =>
        prev.map((u) => ({
          ...u,
          media: u.media.filter((m) => m.storageKey !== target.storageKey),
        })),
      );
    }
  };

  const toggleSharedPhotoOnActiveUnit = (photo: UploadedMediaItem) => {
    if (photo.status !== 'uploaded' || !photo.storageKey) return;
    setUnits((prev) =>
      prev.map((u) => {
        if (u.id !== activeUnit.id) return u;
        const exists = u.media.some((m) => m.storageKey === photo.storageKey);
        if (exists) {
          return { ...u, media: u.media.filter((m) => m.storageKey !== photo.storageKey) };
        }
        if (u.media.length >= 10) {
          toast.error('Each unit supports up to 10 photos');
          return u;
        }
        return {
          ...u,
          media: [
            ...u.media,
            {
              ...photo,
              localId: `shared-unit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            },
          ],
        };
      }),
    );
  };

  const applyAllSharedPhotosToAllUnits = () => {
    const readyPhotos = sharedMedia.filter((m) => m.status === 'uploaded' && m.storageKey);
    if (readyPhotos.length === 0) return;

    setUnits((prev) =>
      prev.map((u) => {
        const existingKeys = new Set(u.media.map((m) => m.storageKey).filter(Boolean));
        const additions: UploadedMediaItem[] = [];
        for (const p of readyPhotos) {
          if (existingKeys.has(p.storageKey)) continue;
          if (u.media.length + additions.length >= 10) break;
          additions.push({
            ...p,
            localId: `shared-all-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          });
        }
        return additions.length > 0 ? { ...u, media: [...u.media, ...additions] } : u;
      }),
    );
    toast.success(`Applied shared photos to all ${units.length} unit${units.length === 1 ? '' : 's'}`);
  };

  const applySharedPackageToAllUnits = () => {
    setUnits((prev) =>
      prev.map((u) => ({
        ...u,
        packageFees: defaultPackageFees.map((f) => ({ ...f })),
        documentTemplateId: defaultDocumentTemplateId,
      })),
    );
    toast.success(`Applied Total Package & contract to all ${units.length} unit${units.length === 1 ? '' : 's'}`);
  };

  const handleSubmit = async (publishImmediately: boolean) => {
    const validUnits = units.filter((u) => u.title.trim().length > 0);
    if (validUnits.length === 0) {
      toast.error('Please fill in at least one unit title');
      return;
    }
    if (anyUploading) {
      toast.error('Please wait for images to finish uploading');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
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
            settlementAccountId: u.settlementAccountId ?? undefined,
            splitProfileId: u.splitProfileId ?? undefined,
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
              u.subAgentCommissionRate.trim() !== ''
                ? Number(u.subAgentCommissionRate)
                : 0,
            includeCommissionInTotal: false,
            packageFees: u.packageFees.filter(
              (f) => f.label.trim().length > 0 && Number(f.amount) > 0,
            ),
            documentTemplateId: u.documentTemplateId ?? undefined,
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

      const res = await request<{
        data: {
          mode: 'QUEUED' | 'SYNC';
          jobId: string | null;
          total: number;
          count: number;
          failed: number;
          errors: BulkJobError[];
        };
      }>('/pm/alliance/listings/bulk', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const data = res.data;

      if (data.mode === 'QUEUED' && data.jobId) {
        setJobState({
          jobId: data.jobId,
          publishImmediately,
          status: 'waiting',
          total: data.total,
          processed: 0,
          created: 0,
          failed: 0,
          errors: [],
          submittedUnitIds: validUnits.map((u) => u.id),
        });
      } else {
        setJobState({
          jobId: null,
          publishImmediately,
          status: 'completed',
          total: data.total,
          processed: data.total,
          created: data.count,
          failed: data.failed,
          errors: data.errors || [],
          submittedUnitIds: validUnits.map((u) => u.id),
        });

        if (data.failed === 0) {
          toast.success(
            `${data.count} unit${data.count === 1 ? '' : 's'} ${publishImmediately ? 'published' : 'saved as drafts'}!`,
          );
        } else {
          toast.error(`${data.count} succeeded, ${data.failed} failed.`);
        }
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit listings');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetryFailedOnly = () => {
    if (!jobState || jobState.errors.length === 0) return;
    const failedIndices = new Set(jobState.errors.map((e) => e.unitIndex));
    const failedIds = new Set(
      jobState.submittedUnitIds.filter((_, idx) => failedIndices.has(idx)),
    );
    const remaining = units.filter((u) => failedIds.has(u.id));
    if (remaining.length > 0) {
      setUnits(remaining);
      setActiveUnitId(remaining[0]!.id);
    }
    setJobState(null);
  };

  const handleStartNewBatch = () => {
    const fresh = createEmptyUnit(sharedDefaults, selectedProperty);
    setUnits([fresh]);
    setActiveUnitId(fresh.id);
    setJobState(null);
  };

  // --- Loading State ---
  if (contextLoading) {
    return (
      <div className="alliance-page" style={{ padding: '64px 20px', textAlign: 'center' }}>
        <Loader2
          size={28}
          color="var(--forest)"
          className="alliance-settings__spin"
          style={{ margin: '0 auto 12px' }}
        />
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Preparing listing workspace...</p>
      </div>
    );
  }

  // --- Full Verification Gate for Unverified Independent Agents ---
  if (context && !context.policy.canPublish) {
    const isPending = context.policy.verificationStatus === 'PENDING_VERIFICATION';
    return (
      <div className="alliance-page">
        <div
          className="bulk-workspace__progress-card"
          style={{ textAlign: 'center', alignItems: 'center', maxWidth: 560, padding: 36 }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'var(--forest-faint)',
              color: 'var(--forest)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldCheck size={28} />
          </div>

          <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--dark)', margin: 0 }}>
            {isPending
              ? 'Verification Under Review'
              : 'Verify Your Account to Publish Listings'}
          </h1>

          <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            {isPending
              ? 'Your verification submission is being reviewed. While you wait, you can still browse Discover, share listings with clients, and earn one-time agent commissions right away.'
              : 'You can start earning right now by sharing verified listings from Discover with your clients. To publish your own properties, complete quick verification (NIESV or Company) or join an approved Principal Agent’s team.'}
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
            <Link
              href="/verify"
              className="btn btn--primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}
            >
              <ShieldCheck size={16} />
              <span>{isPending ? 'View Verification Status' : 'Verify My Account'}</span>
            </Link>
            <Link
              href="/discover"
              className="btn btn--secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}
            >
              <Compass size={16} />
              <span>Browse &amp; Earn in Discover</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // --- Live Redis Queue Progress View ---
  if (jobState) {
    const pct =
      jobState.total > 0 ? Math.round((jobState.processed / jobState.total) * 100) : 0;
    const isDone = jobState.status === 'completed' || jobState.status === 'failed';

    return (
      <div className="alliance-page">
        <div className="bulk-workspace__progress-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {!isDone ? (
              <Loader2 size={24} color="var(--forest)" className="alliance-settings__spin" />
            ) : jobState.failed === 0 && jobState.status === 'completed' ? (
              <CheckCircle2 size={24} color="#16a34a" />
            ) : (
              <AlertCircle size={24} color="#dc2626" />
            )}
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--dark)', margin: 0 }}>
                {!isDone
                  ? `${jobState.publishImmediately ? 'Publishing' : 'Saving'} ${jobState.total} unit${jobState.total === 1 ? '' : 's'}...`
                  : jobState.failed === 0
                    ? `All ${jobState.created} unit${jobState.created === 1 ? '' : 's'} ${jobState.publishImmediately ? 'published' : 'saved as drafts'}!`
                    : `Batch finished with ${jobState.failed} issue${jobState.failed === 1 ? '' : 's'}`}
              </h2>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '2px 0 0' }}>
                {!isDone
                  ? 'Processing in background queue. Each unit is saved independently.'
                  : 'Your listings are now available in My Listings.'}
              </p>
            </div>
          </div>

          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--text-secondary)',
                marginBottom: 6,
              }}
            >
              <span>
                Processed {jobState.processed} of {jobState.total}
              </span>
              <span>{pct}%</span>
            </div>
            <div className="bulk-workspace__progress-bar-track">
              <div className="bulk-workspace__progress-bar-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

          <div className="bulk-workspace__progress-stats">
            <div className="bulk-workspace__progress-stat">
              <div className="bulk-workspace__progress-stat-val" style={{ color: '#16a34a' }}>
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
            <div className="bulk-workspace__progress-stat">
              <div className="bulk-workspace__progress-stat-val">
                {Math.max(0, jobState.total - jobState.processed)}
              </div>
              <div className="bulk-workspace__progress-stat-label">Remaining</div>
            </div>
          </div>

          {jobState.errors.length > 0 && (
            <div className="bulk-workspace__errors-list">
              <strong>Units that could not be saved:</strong>
              {jobState.errors.map((err) => (
                <div key={`${err.unitIndex}-${err.title}`}>
                  • <strong>{err.title}</strong>: {err.message}
                </div>
              ))}
            </div>
          )}

          {isDone && (
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {jobState.errors.length > 0 && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleRetryFailedOnly}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <RotateCcw size={15} />
                  <span>Fix &amp; Retry Failed Units</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn--secondary"
                onClick={handleStartNewBatch}
              >
                Create More Listings
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => router.push('/listings')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <span>View My Listings</span>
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
  const properties = context?.properties || [];

  // Resolve human-readable payout summary for the active unit
  const activeSplit = splitProfiles.find((s) => s.id === activeUnit.splitProfileId) || null;
  const activeAccount =
    settlementAccounts.find((a) => a.id === activeUnit.settlementAccountId) || null;
  const payoutSummaryLabel = activeSplit
    ? `Split Profile: ${activeSplit.name} (${activeSplit.items.map((i) => `${i.percentage}% ${i.lineItemName}`).join(' / ')})`
    : activeAccount
      ? `${activeAccount.bankName} ••••${activeAccount.accountNumber.slice(-4)} (${activeAccount.accountName})`
      : 'Default PM payout account';

  const activePlans: string[] = ['ANNUAL'];
  if (activeUnit.allowFlexibleRent && activeUnit.allowBiannual) activePlans.push('BIANNUAL');
  if (activeUnit.allowFlexibleRent && activeUnit.allowQuarterly) activePlans.push('QUARTERLY');
  const activeBreakdown = calculateFlexibleRentPlans(
    Number(activeUnit.price) || 0,
    'NGN',
    activePlans,
    activeUnit.allowFlexibleRent,
  );
  const activeUnitReady = isUnitReady(activeUnit);
  const hideInheritedLocation = Boolean(selectedProperty) && !showCustomAddress;

  return (
    <div className="alliance-page bulk-workspace">
      {/* Top Header & Sticky Action Controls */}
      <div className="bulk-workspace__header">
        <div>
          <h1 className="page-title bulk-workspace__title-row">
            <Layers size={22} />
            <span>Create Listings</span>
            {selectedProperty && (
              <span
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: 'var(--forest-faint)',
                  color: 'var(--forest)',
                  border: '1px solid rgba(22, 101, 52, 0.16)',
                }}
              >
                {selectedProperty.name}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            {selectedProperty
              ? `Publishing units under ${selectedProperty.name}. Switch property or upload shared building photos on the left.`
              : 'Add 1 or multiple units in one fast 2-column workspace. Upload shared photos once on the left.'}
          </p>
        </div>

        <div className="bulk-workspace__actions">
          <div className="bulk-workspace__summary-pill">
            <span
              className={`bulk-workspace__summary-dot ${
                readyUnits.length < units.length ? 'bulk-workspace__summary-dot--warn' : ''
              }`}
            />
            <span>
              {readyUnits.length} of {units.length} ready
              {totalUploadedPhotos > 0
                ? ` • ${totalUploadedPhotos} photo${totalUploadedPhotos === 1 ? '' : 's'}`
                : ''}
            </span>
          </div>

          <button
            type="button"
            className="btn btn--secondary"
            disabled={isSubmitting || anyUploading || units.every((u) => !u.title.trim())}
            onClick={() => handleSubmit(false)}
          >
            Save Draft{units.length > 1 ? 's' : ''}
          </button>

          <button
            type="button"
            className="btn btn--primary"
            disabled={isSubmitting || anyUploading || units.every((u) => !u.title.trim())}
            onClick={() => handleSubmit(true)}
          >
            {isSubmitting
              ? 'Publishing...'
              : `Publish ${units.filter((u) => u.title.trim()).length || ''} Unit${units.filter((u) => u.title.trim()).length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>

      {/* ROLE-AWARE TOP CONTEXT BAR */}
      {/* 1. Supervised Sub-Agent Banner (Principal-Locked Payout) */}
      {policy?.isSupervisedSubAgent && (
        <div
          className="alliance-card"
          style={{
            padding: '12px 16px',
            background: 'var(--forest-faint)',
            border: '1px solid rgba(22, 101, 52, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
            color: 'var(--dark)',
          }}
        >
          <ShieldCheck size={17} color="var(--forest)" style={{ flexShrink: 0 }} />
          <span>
            <strong>Publishing under Principal ({policy.principalDisplayName}):</strong> Rent
            settlement is automatically linked to your Principal&apos;s account. Your personal bank
            details in Settings are used strictly for your commission payouts.
          </span>
        </div>
      )}

      {/* 2-Column Workspace: Sticky Shared Left Column + Focused Unit Right Column */}
      <div className="bulk-workspace__two-col">
        {/* LEFT COLUMN: Shared Property, Reusable Photos, Default Total Package & Contract */}
        <aside className="bulk-workspace__left-col" aria-label="Shared property and defaults">
          {/* 1. Property Selection / Independent Building Defaults */}
          {policy?.canLinkInventory ? (
            <div className="bulk-workspace__panel-card">
              <div className="bulk-workspace__panel-header">
                <h2 className="bulk-workspace__panel-title">
                  <Building2 size={15} color="var(--forest)" />
                  <span>Property &amp; Building</span>
                </h2>
                <button
                  type="button"
                  className="bulk-workspace__rail-add-btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => setIsQuickPropOpen(true)}
                >
                  <Plus size={13} />
                  <span>New Property</span>
                </button>
              </div>

              <FormSelect
                value={selectedPropertyUuid}
                onChange={handleSelectProperty}
                searchable
                portalOnDesktop
                searchPlaceholder="Search your properties..."
                icon={<Building2 size={15} color="var(--forest)" />}
                options={[
                  {
                    value: '',
                    label: 'Independent listing (no property linked)',
                  },
                  ...properties.map((p) => ({
                    value: p.uuid,
                    label: `${p.name}${p.area ? ` - ${p.area}` : ''}${
                      p.vacantUnits.length > 0 ? ` (${p.vacantUnits.length} vacant)` : ''
                    }`,
                  })),
                ]}
              />

              {selectedProperty && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    paddingTop: 4,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <MapPin size={13} color="var(--forest)" />
                    {[selectedProperty.address, selectedProperty.area, selectedProperty.state]
                      .filter(Boolean)
                      .join(', ') || 'Location inherited'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Landmark size={13} color="var(--forest)" />
                    <strong>{payoutSummaryLabel}</strong>
                  </span>
                </div>
              )}

              {selectedProperty && selectedProperty.vacantUnits.length > 0 && (
                <div
                  style={{
                    paddingTop: 10,
                    borderTop: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Layers size={13} color="var(--forest)" />
                      Import vacant units
                    </span>
                    {selectedProperty.vacantUnits.some((vu) => !importedUnitUuids.has(vu.uuid)) && (
                      <button
                        type="button"
                        className="bulk-workspace__rail-add-btn"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={handleImportAllVacantUnits}
                      >
                        Import All
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {selectedProperty.vacantUnits.map((vu) => {
                      const alreadyAdded = importedUnitUuids.has(vu.uuid);
                      return (
                        <button
                          key={vu.uuid}
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => handleImportVacantUnit(vu)}
                          style={{
                            padding: '4px 9px',
                            borderRadius: 999,
                            border: '1px solid var(--border-strong)',
                            background: alreadyAdded ? 'var(--ivory-dim)' : 'var(--bg)',
                            color: alreadyAdded ? 'var(--text-muted)' : 'var(--dark)',
                            fontSize: 11.5,
                            fontWeight: 600,
                            cursor: alreadyAdded ? 'default' : 'pointer',
                          }}
                        >
                          {alreadyAdded ? `✓ ${vu.unitName}` : `+ ${vu.unitName}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {!selectedProperty && (
            <div className="bulk-workspace__panel-card">
              <button
                type="button"
                className="bulk-workspace__defaults-toggle"
                style={{ padding: 0 }}
                onClick={() => setShowDefaults((prev) => !prev)}
              >
                <span className="bulk-workspace__panel-title">
                  <SlidersHorizontal size={15} color="var(--forest)" />
                  <span>Shared Building Details</span>
                </span>
                {showDefaults ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showDefaults && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="bulk-workspace__row-equal">
                    <div>
                      <label className="bulk-workspace__label bulk-workspace__label--muted">
                        Listing Type
                      </label>
                      <FormSelect
                        portalOnDesktop
                        value={sharedDefaults.intent}
                        onChange={(val) =>
                          setSharedDefaults((p) => ({
                            ...p,
                            intent: val as 'RENT' | 'SALE',
                          }))
                        }
                        options={[
                          { value: 'RENT', label: 'For Rent' },
                          { value: 'SALE', label: 'For Sale' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="bulk-workspace__label bulk-workspace__label--muted">
                        State
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        value={sharedDefaults.state}
                        onChange={(e) =>
                          setSharedDefaults((p) => ({ ...p, state: e.target.value }))
                        }
                        placeholder="Lagos"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="bulk-workspace__label bulk-workspace__label--muted">
                      City / Area
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={sharedDefaults.city}
                      onChange={(e) =>
                        setSharedDefaults((p) => ({ ...p, city: e.target.value }))
                      }
                      placeholder="e.g. Lekki Phase 1"
                    />
                  </div>
                  <div>
                    <label className="bulk-workspace__label bulk-workspace__label--muted">
                      Street / Estate Address
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={sharedDefaults.address}
                      onChange={(e) =>
                        setSharedDefaults((p) => ({ ...p, address: e.target.value }))
                      }
                      placeholder="Estate or street name"
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    style={{ width: '100%', fontSize: 12.5, padding: '7px 12px' }}
                    onClick={applyDefaultsToAll}
                  >
                    Apply to All {units.length} Unit{units.length === 1 ? '' : 's'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Non-Upward-PM Settlement Account Summary */}
          {policy && !policy.canLinkInventory && (policy.isVerifiedPrincipal || policy.isSupervisedSubAgent) && (
            <div className="bulk-workspace__panel-card">
              <div className="bulk-workspace__panel-header">
                <h2 className="bulk-workspace__panel-title">
                  <Landmark size={15} color="var(--forest)" />
                  <span>Rent Settlement</span>
                </h2>
                {!policy.isSupervisedSubAgent && (
                  <Link
                    href="/settings"
                    style={{ fontSize: 12, fontWeight: 600, color: 'var(--forest)', textDecoration: 'none' }}
                  >
                    Manage
                  </Link>
                )}
              </div>
              {settlementAccounts.length === 0 ? (
                <p className="bulk-workspace__panel-subtitle">
                  {policy.isSupervisedSubAgent ? (
                    <>
                      Rent settles to <strong>{policy.principalDisplayName}</strong>&apos;s default
                      account.
                    </>
                  ) : (
                    <>
                      No rent settlement account added yet.{' '}
                      <Link href="/settings" style={{ color: 'var(--forest)', fontWeight: 600 }}>
                        Add one in Settings
                      </Link>
                    </>
                  )}
                </p>
              ) : settlementAccounts.length === 1 ? (
                <p className="bulk-workspace__panel-subtitle" style={{ color: 'var(--dark)' }}>
                  {settlementAccounts[0]!.bankName} ••••
                  {settlementAccounts[0]!.accountNumber.slice(-4)} ({settlementAccounts[0]!.accountName})
                </p>
              ) : (
                <FormSelect
                  portalOnDesktop
                  value={activeUnit.settlementAccountId ? String(activeUnit.settlementAccountId) : ''}
                  onChange={(val) => {
                    const id = val ? Number(val) : null;
                    updateUnit(activeUnit.id, { settlementAccountId: id });
                  }}
                  options={settlementAccounts.map((acc) => ({
                    value: String(acc.id),
                    label: `${acc.title} - ${acc.bankName} (••••${acc.accountNumber.slice(-4)})`,
                  }))}
                />
              )}
            </div>
          )}

          {/* 2. Reusable Shared Photo Library */}
          <div className="bulk-workspace__panel-card">
            <div className="bulk-workspace__panel-header">
              <h2 className="bulk-workspace__panel-title">
                <ImageIcon size={15} color="var(--forest)" />
                <span>Shared Photos</span>
                <span className="bulk-workspace__rail-count">
                  {sharedMedia.filter((m) => m.status === 'uploaded').length}
                </span>
              </h2>
              {sharedMedia.some((m) => m.status === 'uploaded') && (
                <button
                  type="button"
                  className="bulk-workspace__rail-add-btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={applyAllSharedPhotosToAllUnits}
                >
                  Apply to All Units
                </button>
              )}
            </div>
            <p className="bulk-workspace__panel-subtitle">
              Upload building, compound, or shared interior photos once. Click a photo to toggle it
              on Unit #{activeIndex + 1}.
            </p>

            <label
              className={`bulk-workspace__dropzone ${
                isDraggingSharedMedia ? 'bulk-workspace__dropzone--dragging' : ''
              }`}
              style={{ padding: '14px 12px' }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingSharedMedia(true);
              }}
              onDragLeave={() => setIsDraggingSharedMedia(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingSharedMedia(false);
                handleSelectSharedFiles(e.dataTransfer.files);
              }}
            >
              <Upload size={18} color="var(--forest)" />
              <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--dark)' }}>
                Upload shared building photos
              </span>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Up to 20 images (reused across units without re-uploading)
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                  handleSelectSharedFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            {sharedMedia.length > 0 && (
              <div className="bulk-workspace__shared-grid">
                {sharedMedia.map((photo, idx) => {
                  const isAttached = Boolean(
                    photo.storageKey &&
                      activeUnit.media.some((m) => m.storageKey === photo.storageKey),
                  );
                  return (
                    <div
                      key={photo.localId}
                      className={`bulk-workspace__shared-thumb ${
                        isAttached ? 'bulk-workspace__shared-thumb--selected' : ''
                      }`}
                      role="button"
                      tabIndex={0}
                      title={
                        photo.status === 'uploaded'
                          ? isAttached
                            ? 'Click to remove from active unit'
                            : 'Click to attach to active unit'
                          : photo.error || 'Uploading...'
                      }
                      onClick={() => toggleSharedPhotoOnActiveUnit(photo)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSharedPhotoOnActiveUnit(photo);
                        }
                      }}
                    >
                      <img src={photo.previewUrl} alt={`Shared photo ${idx + 1}`} />
                      {photo.status === 'uploading' && (
                        <div className="bulk-workspace__media-status bulk-workspace__media-status--uploading">
                          <Loader2 size={10} className="alliance-settings__spin" />
                        </div>
                      )}
                      {photo.status === 'error' && (
                        <div className="bulk-workspace__media-status bulk-workspace__media-status--error">
                          <AlertCircle size={10} />
                        </div>
                      )}
                      {isAttached && (
                        <span className="bulk-workspace__shared-check" aria-label="Attached">
                          <Check size={11} />
                        </span>
                      )}
                      <button
                        type="button"
                        className="bulk-workspace__shared-remove"
                        aria-label="Remove shared photo"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeSharedMedia(photo.localId);
                        }}
                      >
                        <X size={10} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Default Total Package & Contract */}
          <div className="bulk-workspace__panel-card">
            <div className="bulk-workspace__panel-header">
              <h2 className="bulk-workspace__panel-title">
                <FileText size={15} color="var(--forest)" />
                <span>Default Package &amp; Contract</span>
              </h2>
              <button
                type="button"
                className="bulk-workspace__rail-add-btn"
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={applySharedPackageToAllUnits}
              >
                Apply to All
              </button>
            </div>
            <ListingPackageFeesSection
              basePrice={Number(activeUnit.price) || 0}
              currency="NGN"
              packageFees={defaultPackageFees}
              onPackageFeesChange={setDefaultPackageFees}
              documentTemplateId={defaultDocumentTemplateId}
              onDocumentTemplateIdChange={setDefaultDocumentTemplateId}
              documentTemplates={context?.documentTemplates || []}
            />
          </div>
        </aside>

        {/* RIGHT COLUMN: Compact Units Strip + Focused Unit Editor */}
        <div className="bulk-workspace__right-col">
        <div className="bulk-workspace__rail" aria-label="Units queue">
          <div className="bulk-workspace__rail-header">
            <div className="bulk-workspace__rail-title">
              <span>Units</span>
              <span className="bulk-workspace__rail-count">{units.length}</span>
            </div>
          </div>

          <div className="bulk-workspace__rail-list">
            {units.map((unit, idx) => {
              const isActive = unit.id === activeUnit.id;
              const ready = isUnitReady(unit);
              const uploading = unit.media.some((m) => m.status === 'uploading');
              const cover = unit.media[0]?.previewUrl;
              const priceLabel = formatNaira(unit.price);

              return (
                <div
                  key={unit.id}
                  ref={isActive ? activeQueueItemRef : null}
                  role="button"
                  tabIndex={0}
                  className={`bulk-workspace__queue-item ${
                    isActive ? 'bulk-workspace__queue-item--active' : ''
                  }`}
                  onClick={() => setActiveUnitId(unit.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveUnitId(unit.id);
                    }
                  }}
                >
                  <div className="bulk-workspace__queue-thumb">
                    {cover ? (
                      <img src={cover} alt={unit.title || `Unit #${idx + 1}`} />
                    ) : (
                      <ImageIcon size={15} />
                    )}
                  </div>

                  <div className="bulk-workspace__queue-meta">
                    <div className="bulk-workspace__queue-title">
                      {unit.title.trim() || `Untitled Unit #${idx + 1}`}
                    </div>
                    <div className="bulk-workspace__queue-sub">
                      <span
                        className={`bulk-workspace__queue-status ${
                          uploading
                            ? 'bulk-workspace__queue-status--uploading'
                            : ready
                              ? 'bulk-workspace__queue-status--ready'
                              : 'bulk-workspace__queue-status--incomplete'
                        }`}
                      />
                      <span>
                        {uploading
                          ? 'Uploading photos...'
                          : priceLabel
                            ? `${priceLabel} • ${unit.intent === 'SALE' ? 'Sale' : 'Rent'} • ${unit.bedrooms || 0}bd`
                            : 'Needs title & price'}
                      </span>
                    </div>
                  </div>

                  <div
                    className="bulk-workspace__queue-actions"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="bulk-workspace__icon-btn"
                      title="Duplicate unit details"
                      aria-label={`Duplicate Unit #${idx + 1}`}
                      onClick={() => duplicateUnit(unit)}
                    >
                      <Copy size={13} />
                    </button>
                    {units.length > 1 && (
                      <button
                        type="button"
                        className="bulk-workspace__icon-btn bulk-workspace__icon-btn--danger"
                        title="Remove unit"
                        aria-label={`Remove Unit #${idx + 1}`}
                        onClick={() => removeUnit(unit.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="bulk-workspace__rail-add-btn"
            onClick={addUnit}
            disabled={units.length >= MAX_BATCH_UNITS}
          >
            <Plus size={14} />
            <span>Add Unit</span>
          </button>
        </div>

        {/* Focused Single-Unit Editor */}
        <section className="bulk-workspace__editor" aria-label="Unit editor">
          <div className="bulk-workspace__editor-header">
            <div className="bulk-workspace__editor-heading">
              <span className="bulk-workspace__editor-badge">
                Unit #{activeIndex + 1} of {units.length}
              </span>
              {activeUnit.targetUnitUuid && (
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: '3px 9px',
                    borderRadius: 999,
                    background: 'var(--forest-faint)',
                    color: 'var(--forest)',
                  }}
                >
                  Linked PM Unit
                </span>
              )}
              <span
                className={`bulk-workspace__status-chip ${
                  activeUnitReady
                    ? 'bulk-workspace__status-chip--ready'
                    : 'bulk-workspace__status-chip--incomplete'
                }`}
              >
                {activeUnitReady ? (
                  <>
                    <CheckCircle2 size={12} />
                    <span>Ready to publish</span>
                  </>
                ) : (
                  <>
                    <AlertCircle size={12} />
                    <span>
                      Add title &amp; {activeUnit.intent === 'SALE' ? 'sale price' : 'annual rent'}
                    </span>
                  </>
                )}
              </span>
            </div>

            <div className="bulk-workspace__editor-tools">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => duplicateUnit(activeUnit)}
                style={{
                  padding: '6px 12px',
                  fontSize: 12.5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Copy size={13} />
                <span>Duplicate</span>
              </button>
              {units.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeUnit(activeUnit.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    background: 'transparent',
                    border: '1px solid #fecaca',
                    borderRadius: 8,
                    padding: '6px 10px',
                    color: '#dc2626',
                    cursor: 'pointer',
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>

          <div className="bulk-workspace__editor-body">
            {/* Unit Details Form */}
            <div className="bulk-workspace__fields">
              <div className="bulk-workspace__row-2">
                <div>
                  <label className="bulk-workspace__label">Unit Title *</label>
                  <input
                    ref={titleInputRef}
                    type="text"
                    value={activeUnit.title}
                    onChange={(e) => updateUnit(activeUnit.id, { title: e.target.value })}
                    placeholder={
                      selectedProperty
                        ? `e.g., Flat 2B - ${selectedProperty.name}`
                        : activeUnit.intent === 'SALE'
                          ? 'e.g., 4 Bedroom Terrace Duplex - Lekki Phase 1'
                          : 'e.g., 2 Bedroom Serviced Flat - Lekki Phase 1'
                    }
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="bulk-workspace__label">
                    {activeUnit.intent === 'SALE'
                      ? 'Asking Sale Price (NGN) *'
                      : 'Annual Rent (NGN) *'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={activeUnit.price}
                    onChange={(e) => updateUnit(activeUnit.id, { price: e.target.value })}
                    placeholder={activeUnit.intent === 'SALE' ? '85000000' : '4000000'}
                    className="form-input"
                  />
                  {formatNaira(activeUnit.price) && (
                    <div className="bulk-workspace__price-hint">
                      {formatNaira(activeUnit.price)}
                      {activeUnit.intent === 'RENT' ? ' / year' : ' (outright sale)'}
                    </div>
                  )}
                </div>
              </div>

              <div className="bulk-workspace__row-4">
                <div>
                  <label className="bulk-workspace__label">Listing Type</label>
                  <div className="alliance-intent-switch">
                    <button
                      type="button"
                      className={`alliance-intent-switch__btn ${
                        activeUnit.intent === 'RENT' ? 'alliance-intent-switch__btn--active' : ''
                      }`}
                      onClick={() => updateUnit(activeUnit.id, { intent: 'RENT' })}
                    >
                      <Tag size={13} />
                      <span>Rent</span>
                    </button>
                    <button
                      type="button"
                      className={`alliance-intent-switch__btn ${
                        activeUnit.intent === 'SALE' ? 'alliance-intent-switch__btn--active' : ''
                      }`}
                      onClick={() => updateUnit(activeUnit.id, { intent: 'SALE' })}
                    >
                      <Home size={13} />
                      <span>Sale</span>
                    </button>
                  </div>
                </div>
                <div>
                  <label className="bulk-workspace__label">Property Type</label>
                  <input
                    type="text"
                    list="bulk-property-types"
                    value={activeUnit.propertyType}
                    onChange={(e) => updateUnit(activeUnit.id, { propertyType: e.target.value })}
                    className="form-input"
                  />
                  <datalist id="bulk-property-types">
                    {PROPERTY_TYPE_SUGGESTIONS.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="bulk-workspace__label">Beds</label>
                  <input
                    type="number"
                    min={0}
                    value={activeUnit.bedrooms}
                    onChange={(e) => updateUnit(activeUnit.id, { bedrooms: e.target.value })}
                    className="form-input"
                  />
                </div>
                <div>
                  <label className="bulk-workspace__label">Baths</label>
                  <input
                    type="number"
                    min={0}
                    value={activeUnit.bathrooms}
                    onChange={(e) => updateUnit(activeUnit.id, { bathrooms: e.target.value })}
                    className="form-input"
                  />
                </div>
              </div>

              <div>
                <label className="bulk-workspace__label">Description &amp; Highlights</label>
                <textarea
                  rows={3}
                  value={activeUnit.description}
                  onChange={(e) => updateUnit(activeUnit.id, { description: e.target.value })}
                  placeholder="Unit highlights, service charge, amenities..."
                  className="form-input"
                />
              </div>

              {/* Collapsed Advanced Settings Accordion */}
              <div>
                <button
                  type="button"
                  className="bulk-workspace__advanced-toggle"
                  onClick={() => setShowAdvanced((v) => !v)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <SlidersHorizontal size={15} color="var(--forest)" />
                    <span>Advanced settings</span>
                    <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-muted)' }}>
                      Sharing, commission, unit package override, location &amp; payout
                    </span>
                  </span>
                  {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>

                {showAdvanced && (
                  <div className="bulk-workspace__advanced-body" style={{ marginTop: 10 }}>
                    {/* Per-unit Location Fields */}
                    {hideInheritedLocation ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                        <span>
                          Location inherited from <strong>{selectedProperty?.name}</strong>.
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCustomAddress(true)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--forest)',
                            fontWeight: 600,
                            cursor: 'pointer',
                            fontSize: 12,
                          }}
                        >
                          Customize address
                        </button>
                      </div>
                    ) : (
                      <div className="bulk-workspace__row-3">
                        <div>
                          <label className="bulk-workspace__label">City / Area</label>
                          <input
                            type="text"
                            value={activeUnit.city}
                            onChange={(e) => updateUnit(activeUnit.id, { city: e.target.value })}
                            placeholder="e.g. Lekki"
                            className="form-input"
                          />
                        </div>
                        <div>
                          <label className="bulk-workspace__label">State</label>
                          <input
                            type="text"
                            value={activeUnit.state}
                            onChange={(e) => updateUnit(activeUnit.id, { state: e.target.value })}
                            placeholder="Lagos"
                            className="form-input"
                          />
                        </div>
                        <div>
                          <label className="bulk-workspace__label">Street / Estate Address</label>
                          <input
                            type="text"
                            value={activeUnit.address}
                            onChange={(e) => updateUnit(activeUnit.id, { address: e.target.value })}
                            placeholder="Street or estate name"
                            className="form-input"
                          />
                        </div>
                      </div>
                    )}

                    {/* Per-unit Payout Override (Upward PM) */}
                    {policy?.canLinkInventory && selectedProperty && !policy.isSupervisedSubAgent && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <label className="bulk-workspace__label" style={{ margin: 0 }}>
                            Payout Account / Split Override (Unit #{activeIndex + 1})
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowPayoutOverride((v) => !v)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--forest)',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            {showPayoutOverride ? 'Hide' : 'Customize'}
                          </button>
                        </div>
                        {showPayoutOverride && (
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
                              } else {
                                updateUnit(activeUnit.id, {
                                  settlementAccountId: selectedProperty.settlementAccountId,
                                  splitProfileId: selectedProperty.splitProfileId,
                                });
                              }
                            }}
                            options={[
                              { value: '', label: `Inherit from ${selectedProperty.name}` },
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
                        )}
                      </div>
                    )}

                    {/* Flexible Rent Toggle */}
                    {FLEXIBLE_RENT_ENABLED && activeUnit.intent === 'RENT' && (
                      <div className="bulk-workspace__panel">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 8,
                          }}
                        >
                          <label
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 8,
                              fontSize: 13,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={activeUnit.allowFlexibleRent}
                              onChange={(e) =>
                                updateUnit(activeUnit.id, { allowFlexibleRent: e.target.checked })
                              }
                            />
                            <span>Enable Flexible Rent Plans (Quarterly / Biannual)</span>
                          </label>

                          {activeUnit.allowFlexibleRent && (
                            <div style={{ display: 'flex', gap: 12, fontSize: 12 }}>
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <input
                                  type="checkbox"
                                  checked={activeUnit.allowQuarterly}
                                  onChange={(e) =>
                                    updateUnit(activeUnit.id, { allowQuarterly: e.target.checked })
                                  }
                                />
                                Quarterly
                              </label>
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <input
                                  type="checkbox"
                                  checked={activeUnit.allowBiannual}
                                  onChange={(e) =>
                                    updateUnit(activeUnit.id, { allowBiannual: e.target.checked })
                                  }
                                />
                                Biannual
                              </label>
                            </div>
                          )}
                        </div>

                        {activeUnit.allowFlexibleRent && Number(activeUnit.price) > 0 && (
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                            {activeBreakdown.options
                              .filter((o) => o.plan !== 'ANNUAL')
                              .map((opt) => (
                                <span
                                  key={opt.plan}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    background: '#fff7ed',
                                    color: '#9a3412',
                                    fontWeight: 600,
                                  }}
                                >
                                  {opt.label}: {opt.formattedInstallment}
                                  {opt.periodSuffix}
                                </span>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Agent Sharing Switch & Plain-English One-Time Fee Preview */}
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
                      includeCommissionInTotal={activeUnit.includeCommissionInTotal}
                      onIncludeCommissionInTotalChange={(next) =>
                        updateUnit(activeUnit.id, { includeCommissionInTotal: next })
                      }
                      price={Number(activeUnit.price) || 0}
                      intent={activeUnit.intent}
                      isSubAgent={Boolean(policy?.isSupervisedSubAgent)}
                      principalName={policy?.principalDisplayName}
                    />

                    {/* Per-Unit Total Package & Contract Override */}
                    <ListingPackageFeesSection
                      basePrice={Number(activeUnit.price) || 0}
                      currency="NGN"
                      packageFees={activeUnit.packageFees}
                      onPackageFeesChange={(next) =>
                        updateUnit(activeUnit.id, { packageFees: next })
                      }
                      documentTemplateId={activeUnit.documentTemplateId}
                      onDocumentTemplateIdChange={(next) =>
                        updateUnit(activeUnit.id, { documentTemplateId: next })
                      }
                      documentTemplates={context?.documentTemplates || []}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Eager Multi-Image Uploader */}
            <div className="bulk-workspace__media">
              <label
                className={`bulk-workspace__dropzone ${
                  isDraggingMedia ? 'bulk-workspace__dropzone--dragging' : ''
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingMedia(true);
                }}
                onDragLeave={() => setIsDraggingMedia(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingMedia(false);
                  handleSelectFiles(activeUnit.id, e.dataTransfer.files);
                }}
              >
                <Upload size={22} color="var(--forest)" />
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--dark)' }}>
                  Drop photos here or click to browse
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  JPG, PNG, WEBP • Up to 10 images per unit (uploads immediately)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleSelectFiles(activeUnit.id, e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>

              {activeUnit.media.length > 0 && (
                <div className="bulk-workspace__media-grid">
                  {activeUnit.media.map((m, mIdx) => (
                    <div key={m.localId} className="bulk-workspace__media-card">
                      <img src={m.previewUrl} alt={`Unit photo ${mIdx + 1}`} />
                      {mIdx === 0 && <span className="bulk-workspace__media-cover">Cover</span>}
                      <button
                        type="button"
                        className="bulk-workspace__media-remove"
                        onClick={() => removeMedia(activeUnit.id, m.localId)}
                        aria-label="Remove image"
                      >
                        <X size={12} />
                      </button>
                      <div
                        className={`bulk-workspace__media-status bulk-workspace__media-status--${m.status}`}
                        title={m.error || undefined}
                      >
                        {m.status === 'uploading' && (
                          <Loader2 size={10} className="alliance-settings__spin" />
                        )}
                        {m.status === 'uploaded' && <CheckCircle2 size={10} />}
                        {m.status === 'error' && <AlertCircle size={10} />}
                        <span>
                          {m.status === 'uploading'
                            ? 'Uploading'
                            : m.status === 'uploaded'
                              ? 'Ready'
                              : 'Error'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Editor Navigation */}
          <div className="bulk-workspace__editor-footer">
            <button
              type="button"
              className="btn btn--secondary"
              disabled={activeIndex === 0}
              onClick={() => {
                const prev = units[activeIndex - 1];
                if (prev) setActiveUnitId(prev.id);
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <ChevronLeft size={15} />
              <span>Previous Unit</span>
            </button>

            <button
              type="button"
              className="bulk-workspace__rail-add-btn"
              onClick={addUnit}
              disabled={units.length >= MAX_BATCH_UNITS}
              style={{ padding: '8px 14px', fontSize: 13 }}
            >
              <Plus size={15} />
              <span>Add Another Unit</span>
            </button>

            <button
              type="button"
              className="btn btn--secondary"
              disabled={activeIndex >= units.length - 1}
              onClick={() => {
                const next = units[activeIndex + 1];
                if (next) setActiveUnitId(next.id);
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <span>Next Unit</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </section>
        </div>
      </div>

      {/* Quick-Create Canonical Upward PM Property Modal */}
      <Modal
        isOpen={isQuickPropOpen}
        onClose={() => !quickPropSaving && setIsQuickPropOpen(false)}
        title="Quick-Create Property"
      >
        <form
          onSubmit={handleQuickCreateProperty}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
            Saves directly to your Upward PM portfolio so all units stay linked with zero duplicate
            addresses.
          </p>

          <div>
            <label className="bulk-workspace__label">Property / Estate Name *</label>
            <input
              type="text"
              className="form-input"
              required
              value={quickPropForm.name}
              onChange={(e) => setQuickPropForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g., Admiralty Court"
            />
          </div>

          <div className="bulk-workspace__row-equal">
            <div>
              <label className="bulk-workspace__label">City / Area</label>
              <input
                type="text"
                className="form-input"
                value={quickPropForm.area}
                onChange={(e) => setQuickPropForm((p) => ({ ...p, area: e.target.value }))}
                placeholder="e.g., Lekki Phase 1"
              />
            </div>
            <div>
              <label className="bulk-workspace__label">State</label>
              <input
                type="text"
                className="form-input"
                value={quickPropForm.state}
                onChange={(e) => setQuickPropForm((p) => ({ ...p, state: e.target.value }))}
                placeholder="Lagos"
              />
            </div>
          </div>

          <div>
            <label className="bulk-workspace__label">Street Address</label>
            <input
              type="text"
              className="form-input"
              value={quickPropForm.address}
              onChange={(e) => setQuickPropForm((p) => ({ ...p, address: e.target.value }))}
              placeholder="e.g., 14 Admiralty Way"
            />
          </div>

          <div className="bulk-workspace__row-equal">
            <div>
              <label className="bulk-workspace__label">Property Type</label>
              <input
                type="text"
                list="bulk-property-types"
                className="form-input"
                value={quickPropForm.propertyType}
                onChange={(e) => setQuickPropForm((p) => ({ ...p, propertyType: e.target.value }))}
              />
            </div>
            <div>
              <label className="bulk-workspace__label">Default Payout / Split</label>
              <FormSelect
                portalOnDesktop
                value={quickPropForm.payoutSelection}
                onChange={(val) =>
                  setQuickPropForm((p) => ({ ...p, payoutSelection: val }))
                }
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
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={quickPropSaving}
              onClick={() => setIsQuickPropOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={quickPropSaving}>
              {quickPropSaving ? 'Creating...' : 'Create & Select Property'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
