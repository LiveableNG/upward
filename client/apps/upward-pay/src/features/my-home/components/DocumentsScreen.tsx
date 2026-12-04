'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { type InfiniteData, useQueryClient } from '@tanstack/react-query'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import {
  Clock,
  Download,
  FileText,
  Mail,
  MailOpen,
} from 'lucide-react'
import { PayPageShell } from '@/features/dashboard/components/payment/PayPageShell'
import { Modal } from '@/components/common/Modal'
import { useToast } from '@/components/common/Toast'
import * as myHomeService from '../services/myHomeService'
import { useDocumentsInfinite } from '../hooks/useMyHome'
import { useSelectedProperty } from '../context/MyHomePropertyContext'
import type { HomeDocument, Paginated } from '../types'

function documentTitle(doc: HomeDocument) {
  return doc.is_custom ? doc.document_subject || 'Document' : doc.name || 'Document'
}

function safePdfFilename(title: string) {
  const cleaned = title
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
  const base = cleaned || 'document'
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`
}

function isShareCancel(err: unknown) {
  if (!err || typeof err !== 'object') return false
  const name = 'name' in err ? String(err.name) : ''
  const message = 'message' in err ? String(err.message).toLowerCase() : ''
  return name === 'AbortError' || message.includes('cancel')
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result as string | null
      if (result) {
        const commaIndex = result.indexOf(',')
        resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result)
      } else {
        reject(new Error('Failed to convert blob to base64'))
      }
    }
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'))
    reader.readAsDataURL(blob)
  })
}

async function fetchPdfBase64Native(pdfUrl: string): Promise<string> {
  try {
    const res = await CapacitorHttp.get({
      url: pdfUrl,
      responseType: 'blob',
    })
    if (res.status >= 200 && res.status < 300 && typeof res.data === 'string' && res.data.length > 0) {
      const commaIndex = res.data.indexOf(',')
      return commaIndex >= 0 ? res.data.slice(commaIndex + 1) : res.data
    }
  } catch {
    // Fall back to standard fetch below
  }

  const response = await fetch(pdfUrl)
  if (!response.ok) {
    throw new Error(`Failed to fetch document (${response.status})`)
  }
  return blobToBase64(await response.blob())
}

function statusLabel(status: string) {
  if (status === 'viewed') return 'Viewed'
  if (status === 'downloaded') return 'Downloaded'
  return 'Not viewed'
}

function badgeModifier(status: string) {
  if (status === 'viewed') return 'completed'
  if (status === 'downloaded') return 'ongoing'
  return 'pending'
}

function DocumentStatusBadge({ status }: { status: string }) {
  return (
    <span className={`my-home-list__badge my-home-list__badge--${badgeModifier(status)}`}>
      <span className="my-home-list__badge-dot" />
      {statusLabel(status)}
    </span>
  )
}

function DocumentDetailModal({
  propertyUuid,
  document,
  onClose,
  onStatusChange,
}: {
  propertyUuid: string | null
  document: HomeDocument | null
  onClose: () => void
  onStatusChange: (documentId: string, status: HomeDocument['status']) => void
}) {
  const toast = useToast()
  const [isDownloading, setIsDownloading] = useState(false)
  const pdfUrl = document?.file?.document_link
  const isEmail = document?.document_as === 'email'

  const handleDownload = async () => {
    if (!propertyUuid || !document || !pdfUrl) return

    const filename = safePdfFilename(documentTitle(document))

    try {
      setIsDownloading(true)
      try {
        await myHomeService.markDocumentDownloaded(propertyUuid, document.document_id)
        onStatusChange(document.document_id, 'downloaded')
      } catch {
        // Proceed with download even if status tracking fails
      }

      if (Capacitor.isNativePlatform()) {
        const [{ Filesystem, Directory }, { Share }, base64Data] = await Promise.all([
          import('@capacitor/filesystem'),
          import('@capacitor/share'),
          fetchPdfBase64Native(pdfUrl),
        ])

        const writeResult = await Filesystem.writeFile({
          path: filename,
          data: base64Data,
          directory: Directory.Cache,
        })

        await Share.share({
          title: filename,
          text: `Here is the document: ${filename}`,
          url: writeResult.uri,
          dialogTitle: 'Save or share document',
        })
        return
      }

      try {
        const response = await fetch(pdfUrl)
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }
        const blob = await response.blob()
        const downloadUrl = window.URL.createObjectURL(blob)
        const link = window.document.createElement('a')
        link.href = downloadUrl
        link.download = filename
        window.document.body.appendChild(link)
        link.click()
        window.document.body.removeChild(link)
        window.URL.revokeObjectURL(downloadUrl)
      } catch {
        // Fallback for cross-origin PDFs that disallow fetch() via CORS on web
        window.open(pdfUrl, '_blank', 'noopener,noreferrer')
      }
    } catch (err) {
      if (isShareCancel(err)) return
      toast.error('Could not download this document', 'Download failed')
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <Modal isOpen={!!document} onClose={onClose} size="lg">
      {document ? (
        <div className="my-home-detail">
          <h3 className="my-home-detail__title">{documentTitle(document)}</h3>

          <div className="my-home-doc__meta">
            <span className="my-home-list__date">
              <Clock size={13} />
              {document.sent_at}
            </span>
            <DocumentStatusBadge status={document.status} />
          </div>

          <div className="my-home-doc__viewer">
            {isEmail ? (
              <div className="my-home-doc__email">
                {document.document_sender ? (
                  <p className="my-home-doc__email-from">
                    <strong>From:</strong> {document.document_sender}
                  </p>
                ) : null}
                {document.html_payload ? (
                  <div
                    className="my-home-doc__email-body"
                    dangerouslySetInnerHTML={{ __html: document.html_payload }}
                  />
                ) : (
                  <p className="my-home-doc__empty-body">No content available for this message.</p>
                )}
              </div>
            ) : pdfUrl ? (
              <iframe
                className="my-home-doc__iframe"
                src={`${pdfUrl}#toolbar=0&navpanes=0`}
                title={documentTitle(document)}
              />
            ) : (
              <p className="my-home-doc__empty-body">This document is not available for viewing.</p>
            )}
          </div>

          <div className="my-home-doc__actions">
            {!isEmail && pdfUrl ? (
              <button
                type="button"
                className="my-home-detail__copy-btn"
                onClick={() => void handleDownload()}
                disabled={isDownloading}
              >
                <Download size={15} />
                <span>{isDownloading ? 'Downloading…' : 'Download'}</span>
              </button>
            ) : null}
            <button type="button" className="my-home-detail__secondary-btn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}

export function DocumentsScreen() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { selected, selectedUuid } = useSelectedProperty()
  const query = useDocumentsInfinite(selectedUuid)
  const [openDocument, setOpenDocument] = useState<HomeDocument | null>(null)

  const documents = query.data?.pages.flatMap((page) => page.data) ?? []
  const isEmpty = !query.isPending && documents.length === 0

  const updateDocumentStatus = (documentId: string, status: HomeDocument['status']) => {
    setOpenDocument((prev) =>
      prev?.document_id === documentId ? { ...prev, status } : prev,
    )

    if (selectedUuid) {
      queryClient.setQueryData<InfiniteData<Paginated<HomeDocument>>>(
        ['my-home', 'documents', 'infinite', selectedUuid],
        (prev) => {
          if (!prev) return prev
          return {
            ...prev,
            pages: prev.pages.map((page) => ({
              ...page,
              data: page.data.map((item) =>
                item.document_id === documentId ? { ...item, status } : item,
              ),
            })),
          }
        },
      )

      queryClient.setQueryData<Paginated<HomeDocument>>(
        ['my-home', 'documents', selectedUuid],
        (prev) => {
          if (!prev) return prev
          return {
            ...prev,
            data: prev.data.map((item) =>
              item.document_id === documentId ? { ...item, status } : item,
            ),
          }
        },
      )
    }

    void queryClient.invalidateQueries({ queryKey: ['my-home', 'documents'] })
  }

  const handleOpenDocument = async (document: HomeDocument) => {
    setOpenDocument(document)

    if (
      selectedUuid &&
      document.status !== 'viewed' &&
      document.status !== 'downloaded'
    ) {
      try {
        await myHomeService.markDocumentViewed(selectedUuid, document.document_id)
        updateDocumentStatus(document.document_id, 'viewed')
      } catch {
        // List item still opens; status may refresh on next load
      }
    }
  }

  return (
    <>
      <PayPageShell
        title="Documents"
        subtitle={selected?.unitName || undefined}
        showBack
        onBack={() => router.push('/dashboard/my-home')}
        pinFooter
      >
        {query.isPending ? (
          <div className="my-home-list__loading">
            <span className="my-home-list__spinner" />
          </div>
        ) : isEmpty ? (
          <div className="my-home-list__empty">
            <div className="my-home-list__empty-icon">
              <FileText size={24} />
            </div>
            <h4 className="my-home-list__empty-title">No documents yet</h4>
            <p className="my-home-list__empty-desc">
              Letters and files from your property manager will appear here.
            </p>
          </div>
        ) : (
          <>
            {documents.map((document) => (
              <div
                key={document.document_id}
                className="my-home-list__card my-home-list__card--clickable"
                onClick={() => void handleOpenDocument(document)}
              >
                <div className="my-home-list__card-body">
                  <div className="my-home-list__card-head">
                    <div className="my-home-list__card-head-left">
                      <span className="my-home-doc__icon">
                        {document.document_as === 'email' ? (
                          document.status === 'viewed' || document.status === 'downloaded' ? (
                            <MailOpen size={18} />
                          ) : (
                            <Mail size={18} />
                          )
                        ) : (
                          <FileText size={18} />
                        )}
                      </span>
                      <DocumentStatusBadge status={document.status} />
                    </div>
                    <span className="my-home-list__date">
                      <Clock size={13} />
                      {document.sent_at}
                    </span>
                  </div>

                  <p className="my-home-list__category">{documentTitle(document)}</p>
                  {!document.is_custom && document.document_subject ? (
                    <p className="my-home-list__desc">{document.document_subject}</p>
                  ) : null}
                  {document.template?.document_type ? (
                    <p className="my-home-doc__type">{document.template.document_type}</p>
                  ) : null}
                </div>
                <div className="my-home-list__card-footer">
                  <span className="my-home-list__tap-hint">View document</span>
                </div>
              </div>
            ))}

            {query.hasNextPage ? (
              <button
                type="button"
                className="my-home-list__load-more"
                onClick={() => query.fetchNextPage()}
                disabled={query.isFetchingNextPage}
              >
                {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </button>
            ) : (
              <div className="my-home-list__end">That&apos;s all for now</div>
            )}
          </>
        )}
      </PayPageShell>

      <DocumentDetailModal
        propertyUuid={selectedUuid}
        document={openDocument}
        onClose={() => setOpenDocument(null)}
        onStatusChange={updateDocumentStatus}
      />
    </>
  )
}
