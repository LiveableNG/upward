'use client'

import React, { useMemo } from 'react'
import dynamic from 'next/dynamic'
import type {
  PlaceholderCatalog,
  SaveSignatureInput,
  SignatureBlock,
  SignatureSource,
} from '@upward/document-editor'
import '@upward/document-editor/styles/editor.css'
import { api } from '@/lib/api'
import { useToast } from '@/components/common/Toast'

const UpwardDocumentEditor = dynamic(
  () => import('@upward/document-editor').then((mod) => mod.UpwardDocumentEditor),
  {
    ssr: false,
    loading: () => (
      <div
        className="animate-pulse"
        style={{
          height: '100%',
          minHeight: 360,
          borderRadius: 12,
          background: 'var(--ivory-dim, #f2f1eb)',
          border: '1px solid var(--border)',
        }}
      />
    ),
  },
)

interface RichTextEditorProps {
  value: string
  onChange: (value: string) => void
  height?: number | string
  placeholder?: string
  menubar?: boolean
  toolbar?: string
  disabled?: boolean
  /** Optional document context so managers can insert company signatures. */
  unitUuid?: string
  tenantUuid?: string
}

const PM_PLACEHOLDERS: PlaceholderCatalog = {
  'Tenant Information': {
    TenantName: 'Full name of the tenant',
    TenantFirstName: 'First name of the tenant',
    TenantLastName: 'Last name of the tenant',
    TenantEmail: 'Email address of the tenant',
    TenantPhone: 'Phone number of the tenant',
    TenantAddress: 'Current address of the tenant',
  },
  'Property Information': {
    UnitName: 'Name of the unit',
    UnitNumber: 'Unit number',
    PropertyName: 'Name of the property',
    PropertyAddress: 'Full address of the property',
    PropertyType: 'Type of property',
  },
  'Rent Information': {
    RentStartDate: 'Start date of the rent',
    RentEndDate: 'End date of the rent',
    RentType: 'Type of rent',
    RentDuration: 'Duration of the rent',
    RentAmount: 'Rent amount',
    AmountInWords: 'Rent amount written in words',
    'Next rent start date': 'Start date of the next rent cycle',
    'Next rent end date': 'End date of the next rent cycle',
    'Time frame (period between now/current_time and rent end date)': 'Time remaining until rent end date',
    TimeframeinWords: 'Time remaining written in words',
    ServiceCharge: 'Service charge',
  },
  'Company Information': {
    CompanyName: 'Property management company name',
    CompanyAddress: 'Company address',
    CompanyPhone: 'Company phone number',
    CompanyEmail: 'Company email address',
    ManagerName: 'Property manager name',
    ManagerPhone: 'Property manager phone',
    ManagerEmail: 'Property manager email',
  },
  'Date Information': {
    CurrentDate: 'Current date',
    CurrentMonth: 'Current month name',
    CurrentYear: 'Current year',
    NextMonth: 'Next month name',
    PreviousMonth: 'Previous month name',
  },
  'Financial Information': {
    LastPaymentDate: 'Date of last payment',
    LastPaymentAmount: 'Amount of last payment',
    PaymentInfo: 'All payment instructions',
  },
}

export function RichTextEditor({
  value,
  onChange,
  height = 560,
  placeholder = 'Start typing...',
  menubar = true,
  disabled = false,
  unitUuid,
  tenantUuid,
}: RichTextEditorProps) {
  const { error, success } = useToast()

  const mapSignatureRecord = (sig: any): SignatureBlock => {
    if (sig.type === 'digital') {
      return {
        id: String(sig.id),
        name: `${sig.name} (digital)`,
        isDefault: Boolean(sig.isDefault),
        html: sig.content || '',
      }
    }
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || ''
    const base = apiUrl.replace(/\/api\/v1\/?$/, '')
    const rawUrl = String(sig.fileUrl || '')
    const absoluteUrl = rawUrl.startsWith('http') ? rawUrl : `${base}${rawUrl}`
    const safeAlt = String(sig.name || 'Signature').replace(/"/g, '&quot;')
    return {
      id: String(sig.id),
      name: `${sig.name} (${sig.type})`,
      isDefault: Boolean(sig.isDefault),
      html: `<img src="${absoluteUrl}" alt="${safeAlt}" width="180" height="60" style="max-height:60px;width:auto;" />`,
    }
  }

  const signatures = useMemo<SignatureSource>(
    () => ({
      load: async () => {
        const context = await api.getDocumentSignatureContext({
          unitUuid,
          tenantUuid,
        })
        const list = context?.signatures || []
        return list.map(mapSignatureRecord)
      },
      save: async (input: SaveSignatureInput) => {
        if (input.type === 'digital') {
          const saved = await api.saveSignature({
            name: input.name,
            type: 'digital',
            content: input.content,
          })
          success('Signature saved and ready to reuse.')
          return mapSignatureRecord(saved)
        }

        const uploadRes = await api.uploadSignature({
          base64Data: input.base64Data,
          contentType: input.contentType,
        })
        const saved = await api.saveSignature({
          name: input.name,
          type: input.type,
          fileKey: uploadRes.fileKey,
        })
        success('Signature saved and ready to reuse.')
        return mapSignatureRecord({
          ...saved,
          fileUrl: saved.uuid
            ? `/api/v1/public/documents/signatures/${saved.uuid}/image`
            : uploadRes.publicUrl,
        })
      },
    }),
    [unitUuid, tenantUuid, success],
  )

  return (
    <UpwardDocumentEditor
      value={value}
      onChange={onChange}
      mode="document"
      height={height}
      placeholder={placeholder}
      menubar={menubar}
      disabled={disabled}
      defaultFont="Inter"
      placeholders={PM_PLACEHOLDERS}
      placeholderSyntax="bracket"
      signatures={signatures}
      autosaveKey={`upward_pm_doc_${unitUuid || 'default'}`}
      onError={(msg) => error(msg)}
    />
  )
}
