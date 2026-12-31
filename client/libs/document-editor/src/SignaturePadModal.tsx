'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Loader2,
  PenTool,
  RotateCcw,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type { SaveSignatureInput, SignatureBlock } from './types';

type SignatureTab = 'draw' | 'type' | 'upload';

const CURSIVE_FONTS = [
  { label: 'Dancing Script', value: "'Dancing Script', cursive" },
  { label: 'Great Vibes', value: "'Great Vibes', cursive" },
  { label: 'Pacifico', value: "'Pacifico', cursive" },
  { label: 'Caveat', value: "'Caveat', cursive" },
];

const CURSIVE_FONT_LINK_ID = 'upward-signature-cursive-fonts';

function ensureCursiveFonts() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(CURSIVE_FONT_LINK_ID)) return;
  const link = document.createElement('link');
  link.id = CURSIVE_FONT_LINK_ID;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&family=Pacifico&family=Great+Vibes&family=Caveat:wght@700&display=swap';
  document.head.appendChild(link);
}

function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cropCanvasToDataUrl(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = canvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3] ?? 0;
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const padding = 16;
  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + padding * 2);

  const out = document.createElement('canvas');
  out.width = cropW;
  out.height = cropH;
  const outCtx = out.getContext('2d');
  if (!outCtx) return null;
  outCtx.putImageData(ctx.getImageData(cropX, cropY, cropW, cropH), 0, 0);
  return out.toDataURL('image/png');
}

export interface SignaturePadModalProps {
  isOpen: boolean;
  canSave: boolean;
  onClose: () => void;
  onInsert: (html: string) => void;
  onSave?: (input: SaveSignatureInput) => Promise<SignatureBlock>;
  onError?: (message: string) => void;
}

export function SignaturePadModal({
  isOpen,
  canSave,
  onClose,
  onInsert,
  onSave,
  onError,
}: SignaturePadModalProps) {
  const [mounted, setMounted] = useState(false);
  const [tab, setTab] = useState<SignatureTab>('draw');
  const [sigName, setSigName] = useState('');
  const [saveForReuse, setSaveForReuse] = useState(canSave);
  const [typedText, setTypedText] = useState('');
  const [selectedFont, setSelectedFont] = useState(CURSIVE_FONTS[0]!.value);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [uploadedContentType, setUploadedContentType] = useState('image/png');
  const [hasStroke, setHasStroke] = useState(false);
  const [undoDepth, setUndoDepth] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    ensureCursiveFonts();
    setLocalError(null);
    setSaveForReuse(canSave);
    setSigName('');
    setTypedText('');
    setUploadedPreview(null);
    setUploadedContentType('image/png');
    setHasStroke(false);
    setUndoDepth(0);
    undoStackRef.current = [];
    isDrawingRef.current = false;
    lastPointRef.current = null;
    setTab('draw');
    requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    });
  }, [isOpen, canSave]);

  if (!isOpen || !mounted) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const pt = getCanvasPoint(e);
    if (!canvas || !ctx || !pt) return;

    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on unsupported synthetic events
    }

    undoStackRef.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (undoStackRef.current.length > 40) {
      undoStackRef.current.shift();
    }
    setUndoDepth(undoStackRef.current.length);

    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1e3a8a';
    ctx.fillStyle = '#1e3a8a';

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 2.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);

    isDrawingRef.current = true;
    lastPointRef.current = pt;
    setHasStroke(true);
    setLocalError(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const pt = getCanvasPoint(e);
    if (!canvas || !ctx || !pt) return;

    e.preventDefault();
    const prev = lastPointRef.current;
    if (prev) {
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    lastPointRef.current = pt;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || undoStackRef.current.length === 0) return;
    const snapshot = undoStackRef.current.pop();
    if (snapshot) {
      ctx.putImageData(snapshot, 0, 0);
    }
    setUndoDepth(undoStackRef.current.length);
    if (undoStackRef.current.length === 0) {
      setHasStroke(false);
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    undoStackRef.current = [];
    setUndoDepth(0);
    setHasStroke(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLocalError('Please choose a valid image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLocalError('Signature image must be smaller than 5MB.');
      return;
    }
    setUploadedContentType(file.type || 'image/png');
    setLocalError(null);
    const reader = new FileReader();
    reader.onload = () => setUploadedPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleConfirm = async () => {
    setLocalError(null);
    const shouldSave = canSave && Boolean(onSave) && saveForReuse;
    const trimmedName = sigName.trim();

    if (shouldSave && !trimmedName) {
      setLocalError('Please enter a name so you can reuse this signature.');
      return;
    }

    let saveInput: SaveSignatureInput | null = null;
    let inlineHtml = '';

    if (tab === 'draw') {
      const canvas = canvasRef.current;
      const croppedUrl = canvas ? cropCanvasToDataUrl(canvas) : null;
      if (!croppedUrl || !hasStroke) {
        setLocalError('Please draw your signature on the pad first.');
        return;
      }
      const base64Data = croppedUrl.split(',')[1] || '';
      saveInput = {
        name: trimmedName || 'Drawn Signature',
        type: 'pad',
        base64Data,
        contentType: 'image/png',
      };
      inlineHtml = `<img src="${croppedUrl}" alt="${escapeHtmlText(trimmedName || 'Signature')}" width="180" height="60" style="max-height:60px;width:auto;" />`;
    } else if (tab === 'type') {
      const clean = typedText.trim();
      if (!clean) {
        setLocalError('Please type your signature text.');
        return;
      }
      const content = `<span style="font-family: ${selectedFont}; font-size: 28px; color: #1e3a8a; font-weight: bold; display: inline-block;">${escapeHtmlText(clean)}</span>`;
      saveInput = {
        name: trimmedName || clean,
        type: 'digital',
        content,
      };
      inlineHtml = content;
    } else {
      if (!uploadedPreview) {
        setLocalError('Please upload a signature image first.');
        return;
      }
      const base64Data = uploadedPreview.split(',')[1] || '';
      saveInput = {
        name: trimmedName || 'Uploaded Signature',
        type: 'upload',
        base64Data,
        contentType: uploadedContentType,
      };
      inlineHtml = `<img src="${uploadedPreview}" alt="${escapeHtmlText(trimmedName || 'Signature')}" width="180" height="60" style="max-height:60px;width:auto;" />`;
    }

    if (shouldSave && onSave && saveInput) {
      setSubmitting(true);
      try {
        const saved = await onSave(saveInput);
        onInsert(saved.html);
        onClose();
      } catch (err: any) {
        const msg = err?.message || 'Failed to save signature';
        setLocalError(msg);
        onError?.(msg);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    onInsert(inlineHtml);
    onClose();
  };

  return createPortal(
    <div
      className="upward-sig-modal__overlay"
      onClick={() => !submitting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Create signature"
    >
      <div
        className="upward-sig-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="upward-sig-modal__header">
          <div>
            <h3 className="upward-sig-modal__title">Create signature</h3>
            <p className="upward-sig-modal__sub">
              {canSave
                ? 'Draw, type, or upload a signature and optionally save it for Upward PM and Alliance.'
                : 'Draw, type, or upload a signature to insert at the cursor.'}
            </p>
          </div>
          <button
            type="button"
            className="upward-sig-modal__close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close signature dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="upward-sig-modal__tabs" role="tablist" aria-label="Signature method">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'draw'}
            className={`upward-sig-modal__tab ${tab === 'draw' ? 'upward-sig-modal__tab--active' : ''}`}
            onClick={() => { setTab('draw'); setLocalError(null); }}
          >
            <PenTool size={14} />
            <span>Draw</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'type'}
            className={`upward-sig-modal__tab ${tab === 'type' ? 'upward-sig-modal__tab--active' : ''}`}
            onClick={() => { setTab('type'); setLocalError(null); }}
          >
            <Type size={14} />
            <span>Type</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'upload'}
            className={`upward-sig-modal__tab ${tab === 'upload' ? 'upward-sig-modal__tab--active' : ''}`}
            onClick={() => { setTab('upload'); setLocalError(null); }}
          >
            <Upload size={14} />
            <span>Upload</span>
          </button>
        </div>

        <div className="upward-sig-modal__body">
          {tab === 'draw' && (
            <div className="upward-sig-modal__panel">
              <div className="upward-sig-modal__pad-wrap">
                <canvas
                  ref={canvasRef}
                  width={960}
                  height={320}
                  className="upward-sig-modal__canvas"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                />
                {!hasStroke && (
                  <div className="upward-sig-modal__pad-hint">
                    Sign here using mouse, trackpad, or touch
                  </div>
                )}
              </div>
              <div className="upward-sig-modal__pad-actions">
                <button
                  type="button"
                  className="upward-sig-modal__tool-btn"
                  onClick={handleUndo}
                  disabled={undoDepth === 0}
                >
                  <RotateCcw size={13} />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  className="upward-sig-modal__tool-btn"
                  onClick={handleClear}
                  disabled={!hasStroke}
                >
                  <Trash2 size={13} />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'type' && (
            <div className="upward-sig-modal__panel">
              <div className="upward-sig-modal__field">
                <label className="upward-sig-modal__label">Full name or initials</label>
                <input
                  type="text"
                  className="upward-sig-modal__input"
                  placeholder="e.g., Adewale Balogun"
                  value={typedText}
                  onChange={(e) => { setTypedText(e.target.value); setLocalError(null); }}
                />
              </div>
              <div className="upward-sig-modal__field">
                <label className="upward-sig-modal__label">Handwriting style</label>
                <select
                  className="upward-sig-modal__input"
                  value={selectedFont}
                  onChange={(e) => setSelectedFont(e.target.value)}
                >
                  {CURSIVE_FONTS.map((font) => (
                    <option key={font.label} value={font.value}>
                      {font.label}
                    </option>
                  ))}
                </select>
              </div>
              <div
                className="upward-sig-modal__preview"
                style={{ fontFamily: selectedFont }}
              >
                {typedText.trim() || 'Signature preview'}
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div className="upward-sig-modal__panel">
              <label className="upward-sig-modal__dropzone">
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
                {uploadedPreview ? (
                  <div className="upward-sig-modal__upload-preview">
                    <img src={uploadedPreview} alt="Signature preview" />
                    <span>Click to replace image</span>
                  </div>
                ) : (
                  <div className="upward-sig-modal__upload-empty">
                    <Upload size={22} />
                    <span>Click to choose a signature image</span>
                    <small>PNG, JPG, or WebP (max 5MB)</small>
                  </div>
                )}
              </label>
            </div>
          )}

          {canSave && (
            <div className="upward-sig-modal__save-row">
              <label className="upward-sig-modal__checkbox-label">
                <input
                  type="checkbox"
                  checked={saveForReuse}
                  onChange={(e) => setSaveForReuse(e.target.checked)}
                />
                <span>Save to my signatures for reuse</span>
              </label>
              {saveForReuse && (
                <input
                  type="text"
                  className="upward-sig-modal__input"
                  placeholder="Signature name (e.g., Managing Director)"
                  value={sigName}
                  onChange={(e) => { setSigName(e.target.value); setLocalError(null); }}
                />
              )}
            </div>
          )}

          {localError && <p className="upward-sig-modal__error">{localError}</p>}
        </div>

        <div className="upward-sig-modal__footer">
          <button
            type="button"
            className="upward-sig-modal__btn upward-sig-modal__btn--secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="upward-sig-modal__btn upward-sig-modal__btn--primary"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting && <Loader2 size={14} className="upward-sig-modal__spin" />}
            <span>{canSave && saveForReuse ? 'Save & insert' : 'Insert signature'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
