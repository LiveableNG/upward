'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Maximize2,
  ZoomIn,
  ZoomOut,
  LayoutGrid,
} from 'lucide-react';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import type { PublicAllianceListingMedia } from '../types/alliance.types';
import {
  getAllianceListingMediaList,
  ALLIANCE_REAL_ESTATE_PLACEHOLDERS,
} from '../utils/allianceImages';

interface AllianceGalleryProps {
  media?: PublicAllianceListingMedia[];
  title: string;
  uuid?: string;
  topOverlay?: React.ReactNode;
}

const getTouchDistance = (t1: React.Touch, t2: React.Touch) => {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
};

export const AllianceGallery: React.FC<AllianceGalleryProps> = ({
  media,
  title,
  uuid,
  topOverlay,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [lightboxMode, setLightboxMode] = useState<'TOUR' | 'SINGLE'>('SINGLE');
  const [zoomScale, setZoomScale] = useState(1);
  const [mounted, setMounted] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(1);
  const lastTapRef = useRef<number>(0);

  useBodyScrollLock(isLightboxOpen);

  useEffect(() => {
    setMounted(true);
  }, []);

  const effectiveMedia = getAllianceListingMediaList({ media, uuid: uuid || title }) as Array<
    PublicAllianceListingMedia & { label?: string | null; caption?: string | null }
  >;
  const totalPhotos = effectiveMedia.length;
  const currentPhoto = effectiveMedia[selectedIndex] || effectiveMedia[0];

  const roomChips = effectiveMedia
    .map((m, idx) => ({ idx, label: m.label || m.caption || null }))
    .filter((item): item is { idx: number; label: string } => Boolean(item.label));

  // Sync hero carousel silently when closing lightbox so arrows inside lightbox never glitch
  const closeLightbox = useCallback(() => {
    setIsLightboxOpen(false);
    setZoomScale(1);
    if (trackRef.current) {
      trackRef.current.scrollTo({
        left: selectedIndex * trackRef.current.clientWidth,
        behavior: 'auto',
      });
    }
  }, [selectedIndex]);

  const goToIndex = useCallback(
    (index: number, syncTrack: boolean) => {
      const clamped = ((index % totalPhotos) + totalPhotos) % totalPhotos;
      setSelectedIndex(clamped);
      setZoomScale(1);
      if (syncTrack && trackRef.current) {
        trackRef.current.scrollTo({
          left: clamped * trackRef.current.clientWidth,
          behavior: 'smooth',
        });
      }
    },
    [totalPhotos],
  );

  const handleTrackScroll = () => {
    // Ignore background carousel scroll events while lightbox is open to prevent glitchy jumps
    if (isLightboxOpen || !trackRef.current) return;
    const width = trackRef.current.clientWidth;
    if (width <= 0) return;
    const idx = Math.round(trackRef.current.scrollLeft / width);
    if (idx !== selectedIndex && idx >= 0 && idx < totalPhotos) {
      setSelectedIndex(idx);
    }
  };

  const handlePrev = useCallback(
    (e?: React.MouseEvent, fromLightbox = false) => {
      e?.stopPropagation();
      goToIndex(selectedIndex - 1, !fromLightbox);
    },
    [selectedIndex, goToIndex],
  );

  const handleNext = useCallback(
    (e?: React.MouseEvent, fromLightbox = false) => {
      e?.stopPropagation();
      goToIndex(selectedIndex + 1, !fromLightbox);
    },
    [selectedIndex, goToIndex],
  );

  useEffect(() => {
    if (!isLightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLightbox();
      } else if (e.key === 'ArrowLeft') {
        handlePrev(undefined, true);
      } else if (e.key === 'ArrowRight') {
        handleNext(undefined, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLightboxOpen, closeLightbox, handlePrev, handleNext]);

  // True 2-finger pinch-to-zoom + 1-finger swipe navigation
  const handleLightboxTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartScaleRef.current = zoomScale;
      touchStartXRef.current = null;
    } else if (e.touches.length === 1 && zoomScale <= 1.05) {
      touchStartXRef.current = e.touches[0]?.clientX ?? null;
    }
  };

  const handleLightboxTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = dist / pinchStartDistRef.current;
      const nextScale = Math.max(1, Math.min(3.2, pinchStartScaleRef.current * ratio));
      setZoomScale(nextScale);
    }
  };

  const handleLightboxTouchEnd = (e: React.TouchEvent) => {
    if (pinchStartDistRef.current && e.touches.length < 2) {
      pinchStartDistRef.current = null;
      if (zoomScale < 1.12) setZoomScale(1);
      return;
    }
    if (zoomScale <= 1.05 && touchStartXRef.current !== null) {
      const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
      const delta = endX - touchStartXRef.current;
      touchStartXRef.current = null;
      if (Math.abs(delta) > 48) {
        if (delta < 0) handleNext(undefined, true);
        else handlePrev(undefined, true);
      }
    }
  };

  const handleLightboxImageClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      setZoomScale((prev) => (prev > 1.1 ? 1 : 2.2));
    }
    lastTapRef.current = now;
  };

  const openSingleAt = (index: number) => {
    setSelectedIndex(index);
    setZoomScale(1);
    setLightboxMode('SINGLE');
    setIsLightboxOpen(true);
  };

  const openPhotoTour = () => {
    setZoomScale(1);
    setLightboxMode(totalPhotos > 1 ? 'TOUR' : 'SINGLE');
    setIsLightboxOpen(true);
  };

  // Group photos by room label for the Airbnb-style Photo Tour
  const groupedTourSections = (() => {
    const groups = new Map<
      string,
      Array<{ photo: (typeof effectiveMedia)[number]; idx: number }>
    >();
    effectiveMedia.forEach((photo, idx) => {
      const label = (photo.label || photo.caption || '').trim() || 'Additional photos';
      const arr = groups.get(label) || [];
      arr.push({ photo, idx });
      groups.set(label, arr);
    });
    return Array.from(groups.entries()).map(([label, items]) => ({ label, items }));
  })();
  const hasTaggedRooms = groupedTourSections.some((g) => g.label !== 'Additional photos');

  const lightboxPortal =
    mounted && isLightboxOpen
      ? createPortal(
          <div
            className="pay-alliance-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`${title} photo viewer`}
            onClick={closeLightbox}
          >
            {/* Warm Light Top Bar */}
            <div className="pay-alliance-lightbox__header" onClick={(e) => e.stopPropagation()}>
              <div className="pay-alliance-lightbox__meta">
                {lightboxMode === 'TOUR' ? (
                  <span className="pay-alliance-lightbox__counter">
                    Photo tour ({totalPhotos})
                  </span>
                ) : (
                  <>
                    <span className="pay-alliance-lightbox__counter">
                      {selectedIndex + 1} / {totalPhotos}
                    </span>
                    {(currentPhoto?.label || currentPhoto?.caption) && (
                      <span className="pay-alliance-lightbox__room-tag">
                        {currentPhoto.label || currentPhoto.caption}
                      </span>
                    )}
                  </>
                )}
              </div>
              <div className="pay-alliance-lightbox__actions">
                {totalPhotos > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxMode((m) => (m === 'TOUR' ? 'SINGLE' : 'TOUR'))
                    }
                    className="pay-alliance-lightbox__mode-btn"
                  >
                    <LayoutGrid size={14} />
                    <span>{lightboxMode === 'TOUR' ? 'Viewer' : 'All photos'}</span>
                  </button>
                )}
                {lightboxMode === 'SINGLE' && (
                  <button
                    type="button"
                    onClick={() => setZoomScale((z) => (z > 1.1 ? 1 : 2.2))}
                    className="pay-alliance-lightbox__icon-btn"
                    aria-label={zoomScale > 1.1 ? 'Zoom out' : 'Zoom in'}
                  >
                    {zoomScale > 1.1 ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeLightbox}
                  className="pay-alliance-lightbox__icon-btn"
                  aria-label="Close gallery"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {lightboxMode === 'TOUR' ? (
              <div
                className="pay-alliance-tour"
                onClick={(e) => e.stopPropagation()}
              >
                {hasTaggedRooms ? (
                  <div className="pay-alliance-tour__sections">
                    {groupedTourSections.map((group) => (
                      <div key={group.label} className="pay-alliance-tour__group">
                        <h3 className="pay-alliance-tour__heading">{group.label}</h3>
                        <div className="pay-alliance-tour__grid">
                          {group.items.map(({ photo, idx }) => (
                            <button
                              key={photo.uuid || idx}
                              type="button"
                              className="pay-alliance-tour__tile"
                              onClick={() => openSingleAt(idx)}
                            >
                              <img
                                src={photo.publicUrl}
                                alt={`${title} - ${group.label}`}
                                loading="lazy"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="pay-alliance-tour__grid">
                    {effectiveMedia.map((photo, idx) => (
                      <button
                        key={photo.uuid || idx}
                        type="button"
                        className="pay-alliance-tour__tile"
                        onClick={() => openSingleAt(idx)}
                      >
                        <img
                          src={photo.publicUrl}
                          alt={`${title} - Photo ${idx + 1}`}
                          loading="lazy"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Pinch-to-Zoom & Swipe Stage */}
                <div
                  className="pay-alliance-lightbox__stage"
                  onTouchStart={handleLightboxTouchStart}
                  onTouchMove={handleLightboxTouchMove}
                  onTouchEnd={handleLightboxTouchEnd}
                  onClick={handleLightboxImageClick}
                >
                  <img
                    key={currentPhoto?.uuid || selectedIndex}
                    src={currentPhoto?.publicUrl}
                    alt={`${title} - Photo ${selectedIndex + 1}`}
                    className="pay-alliance-lightbox__img"
                    style={{
                      transform: `scale3d(${zoomScale}, ${zoomScale}, 1)`,
                      cursor: zoomScale > 1.1 ? 'zoom-out' : 'zoom-in',
                    }}
                    onError={(e) => {
                      const target = e.currentTarget;
                      target.onerror = null;
                      target.src =
                        ALLIANCE_REAL_ESTATE_PLACEHOLDERS[
                          selectedIndex % ALLIANCE_REAL_ESTATE_PLACEHOLDERS.length
                        ];
                    }}
                  />

                  {totalPhotos > 1 && zoomScale <= 1.05 && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => handlePrev(e, true)}
                        className="pay-alliance-lightbox__arrow pay-alliance-lightbox__arrow--prev"
                        aria-label="Previous photo"
                      >
                        <ChevronLeft size={22} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleNext(e, true)}
                        className="pay-alliance-lightbox__arrow pay-alliance-lightbox__arrow--next"
                        aria-label="Next photo"
                      >
                        <ChevronRight size={22} />
                      </button>
                    </>
                  )}
                </div>

                {/* Bottom Thumbnails */}
                {totalPhotos > 1 && (
                  <div className="pay-alliance-lightbox__thumbs" onClick={(e) => e.stopPropagation()}>
                    {effectiveMedia.map((item, idx) => (
                      <button
                        key={item.uuid || idx}
                        type="button"
                        onClick={() => goToIndex(idx, false)}
                        className={`pay-alliance-lightbox__thumb ${
                          selectedIndex === idx ? 'pay-alliance-lightbox__thumb--active' : ''
                        }`}
                      >
                        <img
                          src={item.publicUrl}
                          alt={`Photo ${idx + 1}`}
                          className="pay-alliance-lightbox__thumb-img"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="pay-alliance-gallery">
      {/* Desktop Airbnb-style 5-Photo Bento Mosaic (hidden on mobile < 768px) */}
      {totalPhotos >= 2 && (
        <div
          className={`pay-alliance-gallery__mosaic ${
            totalPhotos === 2
              ? 'pay-alliance-gallery__mosaic--two'
              : totalPhotos === 3
                ? 'pay-alliance-gallery__mosaic--three'
                : 'pay-alliance-gallery__mosaic--five'
          }`}
        >
          {topOverlay && <div className="pay-alliance-gallery__top-overlay">{topOverlay}</div>}

          <button
            type="button"
            className="pay-alliance-gallery__mosaic-main"
            onClick={() => openSingleAt(0)}
          >
            <img
              src={effectiveMedia[0].publicUrl}
              alt={`${title} - Main photo`}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = ALLIANCE_REAL_ESTATE_PLACEHOLDERS[0];
              }}
            />
          </button>

          <div className="pay-alliance-gallery__mosaic-grid">
            {effectiveMedia.slice(1, 5).map((item, i) => (
              <button
                key={item.uuid || i + 1}
                type="button"
                className="pay-alliance-gallery__mosaic-cell"
                onClick={() => openSingleAt(i + 1)}
              >
                <img
                  src={item.publicUrl}
                  alt={`${title} - Photo ${i + 2}`}
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src =
                      ALLIANCE_REAL_ESTATE_PLACEHOLDERS[
                        (i + 1) % ALLIANCE_REAL_ESTATE_PLACEHOLDERS.length
                      ];
                  }}
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openPhotoTour}
            className="pay-alliance-gallery__show-all-btn"
          >
            <LayoutGrid size={14} />
            <span>Show all photos</span>
          </button>
        </div>
      )}

      {/* Mobile Swipeable Carousel (and Desktop fallback for single photo) */}
      <div
        className={`pay-alliance-gallery__hero ${
          totalPhotos >= 2 ? 'pay-alliance-gallery__hero--mobile-only' : ''
        }`}
      >
        {topOverlay && <div className="pay-alliance-gallery__top-overlay">{topOverlay}</div>}

        <div
          ref={trackRef}
          className="pay-alliance-gallery__track"
          onScroll={handleTrackScroll}
          onClick={() => openSingleAt(selectedIndex)}
        >
          {effectiveMedia.map((item, idx) => (
            <div key={item.uuid || idx} className="pay-alliance-gallery__slide">
              <img
                src={item.publicUrl}
                alt={`${title} - Photo ${idx + 1}`}
                className="pay-alliance-gallery__main-img"
                loading={idx === 0 ? 'eager' : 'lazy'}
                onError={(e) => {
                  const target = e.currentTarget;
                  target.onerror = null;
                  target.src =
                    ALLIANCE_REAL_ESTATE_PLACEHOLDERS[
                      idx % ALLIANCE_REAL_ESTATE_PLACEHOLDERS.length
                    ];
                }}
              />
            </div>
          ))}
        </div>

        {/* Desktop Nav Arrows */}
        {totalPhotos > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => handlePrev(e, false)}
              className="pay-alliance-gallery__nav-btn pay-alliance-gallery__nav-btn--prev"
              aria-label="Previous image"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={(e) => handleNext(e, false)}
              className="pay-alliance-gallery__nav-btn pay-alliance-gallery__nav-btn--next"
              aria-label="Next image"
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}

        {/* Bottom Overlay: Dots + Fullscreen Counter */}
        <div className="pay-alliance-gallery__bottom-bar">
          {totalPhotos > 1 ? (
            <div className="pay-alliance-gallery__dots" aria-hidden="true">
              {effectiveMedia.slice(0, 7).map((_, idx) => (
                <span
                  key={idx}
                  className={`pay-alliance-gallery__dot ${
                    selectedIndex === idx ? 'pay-alliance-gallery__dot--active' : ''
                  }`}
                />
              ))}
            </div>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openPhotoTour();
            }}
            className="pay-alliance-gallery__counter"
            aria-label="Open photo tour"
          >
            <Maximize2 size={11} />
            <span>
              {selectedIndex + 1} / {totalPhotos}
            </span>
          </button>
        </div>
      </div>

      {/* Optional Room Tour Chips */}
      {roomChips.length > 0 && (
        <div className="pay-alliance-gallery__rooms">
          {roomChips.map((chip) => (
            <button
              key={`${chip.idx}-${chip.label}`}
              type="button"
              onClick={() => openSingleAt(chip.idx)}
              className={`pay-alliance-gallery__room-chip ${
                selectedIndex === chip.idx ? 'pay-alliance-gallery__room-chip--active' : ''
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {lightboxPortal}
    </div>
  );
};
