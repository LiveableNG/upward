'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, LayoutGrid, X } from 'lucide-react';

interface GalleryImage {
  uuid: string;
  publicUrl: string;
  label?: string | null;
}

interface WebAllianceGalleryProps {
  media: GalleryImage[];
  title: string;
}

export function WebAllianceGallery({ media, title }: WebAllianceGalleryProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxMode, setLightboxMode] = useState<'TOUR' | 'SINGLE'>('SINGLE');

  const count = media.length;

  const scrollToIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(count - 1, index));
    setActiveIndex(clamped);
    const el = scrollerRef.current;
    if (el) {
      el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    }
  };

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < count) {
      setActiveIndex(idx);
    }
  };

  const openSingleAt = (idx: number) => {
    setActiveIndex(idx);
    setLightboxMode('SINGLE');
    setLightboxOpen(true);
  };

  const openTour = () => {
    setLightboxMode(count > 1 ? 'TOUR' : 'SINGLE');
    setLightboxOpen(true);
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (lightboxMode === 'SINGLE') {
        if (e.key === 'ArrowRight') setActiveIndex((i) => (i + 1) % count);
        if (e.key === 'ArrowLeft') setActiveIndex((i) => (i - 1 + count) % count);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [lightboxOpen, lightboxMode, count]);

  if (count === 0) return null;

  const groupedSections = (() => {
    const groups = new Map<string, Array<{ photo: GalleryImage; idx: number }>>();
    media.forEach((photo, idx) => {
      const label = (photo.label || '').trim() || 'Additional photos';
      const arr = groups.get(label) || [];
      arr.push({ photo, idx });
      groups.set(label, arr);
    });
    return Array.from(groups.entries()).map(([label, items]) => ({ label, items }));
  })();
  const hasTaggedRooms = groupedSections.some((g) => g.label !== 'Additional photos');

  return (
    <>
      {/* Desktop 5-Photo Bento Mosaic (hidden < 768px) */}
      {count >= 2 && (
        <div
          className={`web-gallery__mosaic ${
            count === 2
              ? 'web-gallery__mosaic--two'
              : count === 3
                ? 'web-gallery__mosaic--three'
                : ''
          }`}
        >
          <button
            type="button"
            className="web-gallery__mosaic-main"
            onClick={() => openSingleAt(0)}
          >
            <img src={media[0]!.publicUrl} alt={`${title} — Main photo`} />
          </button>

          <div className="web-gallery__mosaic-grid">
            {media.slice(1, 5).map((item, i) => (
              <button
                key={item.uuid}
                type="button"
                className="web-gallery__mosaic-cell"
                onClick={() => openSingleAt(i + 1)}
              >
                <img src={item.publicUrl} alt={`${title} — Photo ${i + 2}`} loading="lazy" />
              </button>
            ))}
          </div>

          <button type="button" className="web-gallery__show-all" onClick={openTour}>
            <LayoutGrid size={14} />
            <span>Show all photos</span>
          </button>
        </div>
      )}

      {/* Mobile Swipeable Carousel (and Desktop fallback when only 1 photo) */}
      <div
        className={count >= 2 ? 'web-gallery__hero--mobile-only' : ''}
        style={{
          position: 'relative',
          borderRadius: 16,
          overflow: 'hidden',
          background: '#f0ede6',
        }}
      >
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          style={{
            display: 'flex',
            overflowX: 'auto',
            scrollSnapType: 'x mandatory',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none',
          }}
        >
          {media.map((item, idx) => (
            <div
              key={item.uuid}
              onClick={() => openSingleAt(idx)}
              style={{
                flex: '0 0 100%',
                width: '100%',
                aspectRatio: '16 / 10',
                maxHeight: 440,
                minHeight: 250,
                scrollSnapAlign: 'start',
                cursor: 'zoom-in',
              }}
            >
              <img
                src={item.publicUrl}
                alt={`${title} — photo ${idx + 1}`}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </div>
          ))}
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => scrollToIndex((activeIndex - 1 + count) % count)}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 34,
                height: 34,
                borderRadius: '50%',
                border: '1px solid rgba(255,255,255,0.25)',
                background: 'rgba(20, 20, 19, 0.56)',
                backdropFilter: 'blur(8px)',
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => scrollToIndex((activeIndex + 1) % count)}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 34,
                height: 34,
                borderRadius: '50%',
                border: '1px solid rgba(255,255,255,0.25)',
                background: 'rgba(20, 20, 19, 0.56)',
                backdropFilter: 'blur(8px)',
                color: '#fff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronRight size={17} />
            </button>
          </>
        )}

        <div
          style={{
            position: 'absolute',
            left: 14,
            right: 14,
            bottom: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            pointerEvents: 'none',
          }}
        >
          <div style={{ display: 'flex', gap: 5, pointerEvents: 'auto' }}>
            {media.slice(0, 7).map((m, idx) => (
              <button
                key={m.uuid}
                type="button"
                aria-label={`View photo ${idx + 1}`}
                onClick={() => scrollToIndex(idx)}
                style={{
                  width: idx === activeIndex ? 16 : 6,
                  height: 6,
                  borderRadius: 999,
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  background: idx === activeIndex ? '#ffffff' : 'rgba(255,255,255,0.5)',
                  transition: 'width 180ms ease',
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={openTour}
            style={{
              pointerEvents: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 10px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(20, 20, 19, 0.65)',
              backdropFilter: 'blur(8px)',
              color: '#fff',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Expand size={11} />
            <span>
              {activeIndex + 1} / {count}
            </span>
          </button>
        </div>
      </div>

      {/* Lightbox & Photo Tour Modal */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} photo gallery`}
          onClick={() => setLightboxOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: '#faf9f5',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 20px',
              borderBottom: '1px solid rgba(20, 20, 19, 0.08)',
              background: '#ffffff',
            }}
          >
            <span style={{ fontSize: 14, fontWeight: 700, color: '#141413' }}>
              {lightboxMode === 'TOUR'
                ? `Photo tour (${count})`
                : `${activeIndex + 1} / ${count}${media[activeIndex]?.label ? ` · ${media[activeIndex]!.label}` : ''}`}
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {count > 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxMode((m) => (m === 'TOUR' ? 'SINGLE' : 'TOUR'))}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 34,
                    padding: '0 12px',
                    borderRadius: 999,
                    border: '1px solid rgba(20, 20, 19, 0.14)',
                    background: '#fff',
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <LayoutGrid size={13} />
                  <span>{lightboxMode === 'TOUR' ? 'Viewer' : 'All photos'}</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Close gallery"
                onClick={() => setLightboxOpen(false)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid rgba(20, 20, 19, 0.14)',
                  background: '#fff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {lightboxMode === 'TOUR' ? (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '20px 20px 48px',
                maxWidth: 960,
                width: '100%',
                margin: '0 auto',
                boxSizing: 'border-box',
              }}
            >
              {hasTaggedRooms ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
                  {groupedSections.map((group) => (
                    <div key={group.label}>
                      <h3 style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700, color: '#141413' }}>
                        {group.label}
                      </h3>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                          gap: 10,
                        }}
                      >
                        {group.items.map(({ photo, idx }) => (
                          <button
                            key={photo.uuid}
                            type="button"
                            onClick={() => openSingleAt(idx)}
                            style={{
                              border: 'none',
                              padding: 0,
                              borderRadius: 10,
                              overflow: 'hidden',
                              aspectRatio: '4 / 3',
                              cursor: 'pointer',
                              background: '#f0ede6',
                            }}
                          >
                            <img
                              src={photo.publicUrl}
                              alt={`${title} - ${group.label}`}
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                    gap: 10,
                  }}
                >
                  {media.map((photo, idx) => (
                    <button
                      key={photo.uuid}
                      type="button"
                      onClick={() => openSingleAt(idx)}
                      style={{
                        border: 'none',
                        padding: 0,
                        borderRadius: 10,
                        overflow: 'hidden',
                        aspectRatio: '4 / 3',
                        cursor: 'pointer',
                        background: '#f0ede6',
                      }}
                    >
                      <img
                        src={photo.publicUrl}
                        alt={`${title} - Photo ${idx + 1}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                flex: 1,
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 20,
                overflow: 'hidden',
              }}
            >
              <img
                src={media[activeIndex]!.publicUrl}
                alt={`${title} — photo ${activeIndex + 1}`}
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  borderRadius: 12,
                  objectFit: 'contain',
                }}
              />
              {count > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() => setActiveIndex((i) => (i - 1 + count) % count)}
                    style={{
                      position: 'absolute',
                      left: 16,
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      border: '1px solid rgba(20, 20, 19, 0.14)',
                      background: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    }}
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => setActiveIndex((i) => (i + 1) % count)}
                    style={{
                      position: 'absolute',
                      right: 16,
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      border: '1px solid rgba(20, 20, 19, 0.14)',
                      background: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    }}
                  >
                    <ChevronRight size={20} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
