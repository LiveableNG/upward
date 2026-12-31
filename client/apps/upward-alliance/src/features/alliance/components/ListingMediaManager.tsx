'use client'

import React, { useState, useRef, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  UploadCloud,
  X,
  ArrowLeft,
  Star,
  Loader2,
  AlertCircle,
  Plus,
  Images,
  Check,
} from 'lucide-react'
import {
  useListingMedia,
  useUploadListingMedia,
  useReorderListingMedia,
  useDeleteListingMedia,
} from '../hooks/useAlliance'
import { request } from '@/lib/api-client'
import { SHORTLET_PHOTO_ROOM_TAGS } from '@upward/client-shared'

interface ListingMediaManagerProps {
  listingUuid: string
  propertyUuid?: string | null
  isArchived?: boolean
  photoLabels?: Record<string, string>
  onPhotoLabelChange?: (mediaUuid: string, roomLabel: string) => void | Promise<void>
}

interface MediaLibraryItem {
  assetUuid: string | null
  storageKey: string
  publicUrl: string
  previewUrl: string
  mimeType: string
  fileSize: number
  propertyUuid: string | null
  label: string | null
  source: 'LIBRARY' | 'LISTING'
}

interface OptimisticUpload {
  id: string
  filename: string
  previewUrl: string
}

const MAX_IMAGES = 15
const MAX_FILE_SIZE_MB = 15
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export function ListingMediaManager({
  listingUuid,
  propertyUuid = null,
  isArchived = false,
  photoLabels,
  onPhotoLabelChange,
}: ListingMediaManagerProps) {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [uploadingQueue, setUploadingQueue] = useState<OptimisticUpload[]>([])
  const [isGalleryOpen, setIsGalleryOpen] = useState(false)
  const [isRoomTagOpen, setIsRoomTagOpen] = useState(false)
  const [isLoadingGallery, setIsLoadingGallery] = useState(false)
  const [galleryItems, setGalleryItems] = useState<MediaLibraryItem[]>([])
  const [galleryFilter, setGalleryFilter] = useState<'ALL' | 'PROPERTY'>('ALL')
  const [togglingKey, setTogglingKey] = useState<string | null>(null)

  const { data: media = [], isLoading } = useListingMedia(listingUuid)
  const uploadMutation = useUploadListingMedia()
  const reorderMutation = useReorderListingMedia()
  const deleteMutation = useDeleteListingMedia()

  const isMutating =
    uploadMutation.isPending ||
    reorderMutation.isPending ||
    deleteMutation.isPending ||
    uploadingQueue.length > 0 ||
    togglingKey !== null

  const attachedByKey = useMemo(() => {
    const map = new Map<string, string>()
    for (const m of media) {
      if (m.storageKey) map.set(m.storageKey, m.uuid)
    }
    return map
  }, [media])

  const filteredGalleryItems = useMemo(() => {
    if (galleryFilter === 'PROPERTY' && propertyUuid) {
      return galleryItems.filter((item) => item.propertyUuid === propertyUuid)
    }
    return galleryItems
  }, [galleryItems, galleryFilter, propertyUuid])

  const loadGallery = async () => {
    setIsLoadingGallery(true)
    try {
      const res = await request<{ data: { items: MediaLibraryItem[] } }>(
        '/pm/alliance/media-library',
      )
      setGalleryItems(Array.isArray(res.data?.items) ? res.data.items : [])
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to load saved media gallery')
    } finally {
      setIsLoadingGallery(false)
    }
  }

  const handleToggleGallery = () => {
    const next = !isGalleryOpen
    setIsGalleryOpen(next)
    if (next && galleryItems.length === 0 && !isLoadingGallery) {
      void loadGallery()
    }
  }

  const handleToggleGalleryItem = async (item: MediaLibraryItem) => {
    if (isArchived || isMutating) return
    setErrorMessage(null)
    const existingMediaUuid = attachedByKey.get(item.storageKey)

    if (existingMediaUuid) {
      setTogglingKey(item.storageKey)
      try {
        await deleteMutation.mutateAsync({ listingUuid, mediaUuid: existingMediaUuid })
      } catch (err: any) {
        setErrorMessage(err?.message || 'Failed to remove image from listing')
      } finally {
        setTogglingKey(null)
      }
      return
    }

    if (media.length + uploadingQueue.length >= MAX_IMAGES) {
      setErrorMessage(`You can attach a maximum of ${MAX_IMAGES} images per listing.`)
      return
    }

    setTogglingKey(item.storageKey)
    try {
      await request(`/pm/alliance/listings/${listingUuid}/media/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          storageKey: item.storageKey,
          publicUrl: item.publicUrl,
          mimeType: item.mimeType || 'image/jpeg',
          fileSize: item.fileSize || 1,
        }),
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['alliance-listing-media', listingUuid] }),
        queryClient.invalidateQueries({ queryKey: ['alliance-listing', listingUuid] }),
      ])
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to attach image from gallery')
    } finally {
      setTogglingKey(null)
    }
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || isArchived) return
    setErrorMessage(null)

    const fileList = Array.from(files)
    const currentTotal = media.length + uploadingQueue.length

    if (currentTotal + fileList.length > MAX_IMAGES) {
      setErrorMessage(`You can upload a maximum of ${MAX_IMAGES} images per listing. (Remaining slots: ${Math.max(0, MAX_IMAGES - currentTotal)})`)
      return
    }

    // Pre-validate file formats and sizes
    const validFiles: File[] = []
    for (const file of fileList) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setErrorMessage(`"${file.name}" has an unsupported format. Allowed: JPG, PNG, WEBP.`)
        return
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setErrorMessage(`"${file.name}" exceeds the ${MAX_FILE_SIZE_MB}MB size limit.`)
        return
      }
      validFiles.push(file)
    }

    if (validFiles.length === 0) return

    // Create instant local object URLs for optimistic zero-latency preview
    const newOptimisticItems: OptimisticUpload[] = validFiles.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random()}`,
      filename: file.name,
      previewUrl: URL.createObjectURL(file),
    }))

    setUploadingQueue((prev) => [...prev, ...newOptimisticItems])

    // Reset input immediately so user can select more if needed
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }

    // Upload in parallel using Promise.allSettled for maximum speed
    const uploadTasks = validFiles.map(async (file, idx) => {
      const optimisticId = newOptimisticItems[idx]?.id
      try {
        await uploadMutation.mutateAsync({ listingUuid, file })
      } catch (err: any) {
        setErrorMessage((prev) =>
          prev ? `${prev}; ${file.name}: ${err.message || 'Upload failed'}` : `Failed to upload ${file.name}: ${err.message || 'Network error'}`
        )
      } finally {
        if (optimisticId) {
          setUploadingQueue((prev) => {
            const item = prev.find((p) => p.id === optimisticId)
            if (item) URL.revokeObjectURL(item.previewUrl)
            return prev.filter((p) => p.id !== optimisticId)
          })
        }
      }
    })

    await Promise.allSettled(uploadTasks)
  }

  const handleMove = async (index: number, direction: 'left' | 'right') => {
    if (isArchived || isMutating) return
    const targetIndex = direction === 'left' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= media.length) return

    const newOrder = [...media]
    const temp = newOrder[index]
    newOrder[index] = newOrder[targetIndex]
    newOrder[targetIndex] = temp

    try {
      await reorderMutation.mutateAsync({
        listingUuid,
        mediaUuids: newOrder.map((m) => m.uuid),
      })
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to reorder images')
    }
  }

  const handleDelete = async (mediaUuid: string) => {
    if (isArchived || isMutating) return
    try {
      await deleteMutation.mutateAsync({ listingUuid, mediaUuid })
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to delete image')
    }
  }

  const hasMedia = media.length > 0 || uploadingQueue.length > 0
  const coverImage = media.length > 0 ? media[0] : null
  const optimisticCover = !coverImage && uploadingQueue.length > 0 ? uploadingQueue[0] : null
  const galleryImages = media.length > 1 ? media.slice(1) : []

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp"
        multiple
        disabled={isArchived}
        onChange={(e) => handleFiles(e.target.files)}
        style={{ display: 'none' }}
      />

      {errorMessage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'var(--error-bg)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: 'var(--radius-sm)',
            padding: '8px 12px',
            fontSize: '12.5px',
            color: 'var(--error)',
          }}
        >
          <AlertCircle size={15} />
          <span style={{ flex: 1 }}>{errorMessage}</span>
          <button
            onClick={() => setErrorMessage(null)}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--error)',
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Media Content Display */}
      {isLoading ? (
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Loader2 size={20} className="animate-spin" style={{ margin: '0 auto 6px' }} />
          <div style={{ fontSize: '12.5px' }}>Loading photography...</div>
        </div>
      ) : !hasMedia ? (
        /* Compact, refined empty state */
        <div
          onClick={() => !isArchived && fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            handleFiles(e.dataTransfer.files)
          }}
          style={{
            border: '1.5px dashed var(--border-strong)',
            borderRadius: 'var(--radius-md)',
            padding: '20px 16px',
            textAlign: 'center',
            cursor: isArchived ? 'default' : 'pointer',
            background: 'var(--ivory-dim)',
            transition: 'all 0.2s ease',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              background: 'rgba(22, 101, 52, 0.08)',
              color: 'var(--forest)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <UploadCloud size={20} />
          </div>
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>
              Add Listing Photography
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
              Instant optimized upload &bull; Max {MAX_IMAGES} high-res photos
            </div>
          </div>
          {!isArchived && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
              <button
                type="button"
                className="alliance-btn alliance-btn--secondary"
                onClick={(e) => {
                  e.stopPropagation()
                  handleToggleGallery()
                }}
                style={{ height: '32px', padding: '0 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Images size={13} /> From Gallery
              </button>
              <button
                type="button"
                className="alliance-btn alliance-btn--secondary"
                onClick={(e) => {
                  e.stopPropagation()
                  fileInputRef.current?.click()
                }}
                style={{ height: '32px', padding: '0 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Plus size={13} /> Select Photos
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Gallery with Primary Cover & Thumbnails */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Primary Cover Image Preview */}
          {(coverImage || optimisticCover) && (
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '240px',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden',
                background: 'var(--ivory-dim)',
                border: '1.5px solid var(--forest)',
                boxShadow: '0 2px 10px var(--forest-glow)',
              }}
            >
              <img
                src={coverImage ? coverImage.publicUrl : optimisticCover!.previewUrl}
                alt="Primary listing cover"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                  filter: !coverImage && optimisticCover ? 'brightness(0.9) blur(1px)' : 'none',
                  transition: 'filter 0.3s ease',
                }}
              />

              {/* Cover Badge */}
              <div
                style={{
                  position: 'absolute',
                  top: '10px',
                  left: '10px',
                  background: 'var(--forest)',
                  color: '#ffffff',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: '9999px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
                }}
              >
                {!coverImage && optimisticCover ? (
                  <>
                    <Loader2 size={11} className="animate-spin" />
                    Optimizing & Uploading...
                  </>
                ) : (
                  <>
                    <Star size={11} fill="#ffffff" />
                    Cover Photo
                  </>
                )}
              </div>

              {/* Delete Cover Button */}
              {!isArchived && coverImage && (
                <button
                  type="button"
                  onClick={() => handleDelete(coverImage.uuid)}
                  disabled={isMutating}
                  title="Remove image"
                  style={{
                    position: 'absolute',
                    top: '10px',
                    right: '10px',
                    background: 'rgba(0, 0, 0, 0.65)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '50%',
                    width: '28px',
                    height: '28px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: isMutating ? 'not-allowed' : 'pointer',
                    backdropFilter: 'blur(4px)',
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {/* Secondary Photo Strip & Optimistic Upload Indicators */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {galleryImages.map((item, idx) => {
              const actualIndex = idx + 1
              return (
                <div
                  key={item.uuid}
                  style={{
                    position: 'relative',
                    width: '76px',
                    height: '76px',
                    borderRadius: 'var(--radius-sm)',
                    overflow: 'hidden',
                    border: '1px solid var(--border)',
                    background: 'var(--ivory-dim)',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={item.publicUrl}
                    alt={`Photo ${actualIndex + 1}`}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />

                  {/* Reorder Left */}
                  {!isArchived && (
                    <button
                      type="button"
                      onClick={() => handleMove(actualIndex, 'left')}
                      disabled={isMutating}
                      title="Move closer to cover"
                      style={{
                        position: 'absolute',
                        bottom: '2px',
                        left: '2px',
                        background: 'rgba(0, 0, 0, 0.6)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '3px',
                        width: '18px',
                        height: '18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <ArrowLeft size={10} />
                    </button>
                  )}

                  {/* Delete button */}
                  {!isArchived && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item.uuid)}
                      disabled={isMutating}
                      title="Remove image"
                      style={{
                        position: 'absolute',
                        top: '2px',
                        right: '2px',
                        background: 'rgba(0, 0, 0, 0.6)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '50%',
                        width: '18px',
                        height: '18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <X size={10} />
                    </button>
                  )}
                </div>
              )
            })}

            {/* Optimistic Pending Upload Thumbnails */}
            {uploadingQueue.map((item, idx) => {
              // If there was no cover image, item 0 is already shown in the big cover box
              if (!coverImage && idx === 0) return null
              return (
                <div
                  key={item.id}
                  style={{
                    position: 'relative',
                    width: '76px',
                    height: '76px',
                    borderRadius: 'var(--radius-sm)',
                    overflow: 'hidden',
                    border: '1.5px solid #3b82f6',
                    background: 'var(--ivory-dim)',
                    flexShrink: 0,
                    boxShadow: '0 0 8px rgba(59, 130, 246, 0.3)',
                  }}
                >
                  <img
                    src={item.previewUrl}
                    alt={item.filename}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                      filter: 'brightness(0.75) blur(1px)',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'rgba(0, 0, 0, 0.25)',
                    }}
                  >
                    <Loader2 size={16} className="animate-spin" style={{ color: '#ffffff' }} />
                  </div>
                </div>
              )
            })}

            {/* Add More Photos / Pick From Gallery Buttons */}
            {!isArchived && (
              <>
                {media.length + uploadingQueue.length < MAX_IMAGES && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isArchived}
                    style={{
                      width: '76px',
                      height: '76px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1.5px dashed var(--border-strong)',
                      background: 'var(--ivory-dim)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '3px',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      flexShrink: 0,
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <Plus size={16} color="var(--forest)" />
                    <span style={{ fontSize: '10.5px', fontWeight: 700 }}>Upload</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleGallery}
                  style={{
                    width: '76px',
                    height: '76px',
                    borderRadius: 'var(--radius-sm)',
                    border: isGalleryOpen
                      ? '1.5px solid var(--forest)'
                      : '1px solid var(--border-strong)',
                    background: isGalleryOpen ? 'var(--forest-faint)' : 'var(--surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '3px',
                    color: isGalleryOpen ? 'var(--forest)' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    flexShrink: 0,
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Images size={16} color="var(--forest)" />
                  <span style={{ fontSize: '10.5px', fontWeight: 700 }}>Gallery</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Inline Saved Media Gallery Picker */}
      {!isArchived && isGalleryOpen && (
        <div
          style={{
            marginTop: 4,
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--surface)',
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>
                Saved Media Library
              </span>
              {propertyUuid && (
                <div style={{ display: 'inline-flex', gap: 4 }}>
                  <button
                    type="button"
                    onClick={() => setGalleryFilter('ALL')}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 999,
                      padding: '2px 9px',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: galleryFilter === 'ALL' ? 'var(--forest-faint)' : 'transparent',
                      color: galleryFilter === 'ALL' ? 'var(--forest)' : 'var(--text-muted)',
                    }}
                  >
                    All ({galleryItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryFilter('PROPERTY')}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 999,
                      padding: '2px 9px',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: galleryFilter === 'PROPERTY' ? 'var(--forest-faint)' : 'transparent',
                      color: galleryFilter === 'PROPERTY' ? 'var(--forest)' : 'var(--text-muted)',
                    }}
                  >
                    This property ({galleryItems.filter((i) => i.propertyUuid === propertyUuid).length})
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsGalleryOpen(false)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-muted)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Done
            </button>
          </div>

          {isLoadingGallery ? (
            <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
              <Loader2 size={18} className="animate-spin" style={{ margin: '0 auto 6px' }} />
              Loading saved photos...
            </div>
          ) : filteredGalleryItems.length === 0 ? (
            <div style={{ padding: '16px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
              No saved photos found in your library.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))',
                gap: 8,
                maxHeight: 260,
                overflowY: 'auto',
              }}
            >
              {filteredGalleryItems.map((item) => {
                const isAttached = attachedByKey.has(item.storageKey)
                const isBusy = togglingKey === item.storageKey
                return (
                  <button
                    key={item.storageKey}
                    type="button"
                    onClick={() => void handleToggleGalleryItem(item)}
                    disabled={isMutating && !isBusy}
                    title={isAttached ? 'Click to remove from listing' : 'Click to attach to listing'}
                    style={{
                      position: 'relative',
                      aspectRatio: '1 / 1',
                      padding: 0,
                      borderRadius: 'var(--radius-sm)',
                      overflow: 'hidden',
                      border: isAttached ? '2px solid var(--forest)' : '1px solid var(--border)',
                      background: 'var(--ivory-dim)',
                      cursor: isMutating ? 'wait' : 'pointer',
                    }}
                  >
                    <img
                      src={item.previewUrl || item.publicUrl}
                      alt={item.label || 'Saved photo'}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                        opacity: isBusy ? 0.5 : 1,
                      }}
                    />
                    {isBusy ? (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'rgba(0, 0, 0, 0.25)',
                        }}
                      >
                        <Loader2 size={16} className="animate-spin" color="#ffffff" />
                      </div>
                    ) : isAttached ? (
                      <div
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          background: 'var(--forest)',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
                        }}
                      >
                        <Check size={12} strokeWidth={3} />
                      </div>
                    ) : null}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Optional Room Tags for Shortlet Photo Tour */}
      {onPhotoLabelChange && media.length > 0 && !isArchived && (
        <div
          style={{
            marginTop: 10,
            paddingTop: 10,
            borderTop: '1px solid var(--border)',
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
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Optional room tags ({Object.keys(photoLabels || {}).length} of {media.length} tagged for Photo Tour)
            </span>
            <button
              type="button"
              className="ds-text-btn"
              onClick={() => setIsRoomTagOpen((v) => !v)}
            >
              {isRoomTagOpen ? 'Done' : 'Label rooms'}
            </button>
          </div>

          {isRoomTagOpen && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                gap: 10,
                marginTop: 10,
              }}
            >
              {media.map((item, idx) => (
                <div
                  key={item.uuid}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <img
                    src={item.publicUrl}
                    alt={`Photo ${idx + 1}`}
                    style={{
                      width: '100%',
                      aspectRatio: '16 / 10',
                      objectFit: 'cover',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                    }}
                  />
                  <select
                    className="form-input"
                    value={photoLabels?.[item.uuid] || ''}
                    onChange={(e) => void onPhotoLabelChange(item.uuid, e.target.value)}
                    style={{ height: 30, fontSize: 12, padding: '0 8px' }}
                  >
                    <option value="">Untagged</option>
                    {SHORTLET_PHOTO_ROOM_TAGS.map((tag) => (
                      <option key={tag} value={tag}>
                        {tag}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
