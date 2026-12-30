'use client';

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import Editor, {
  EditorMode,
  PageMode,
  getElementListByHTML,
} from '@hufe921/canvas-editor';
import type { IEditorOption, IElement } from '@hufe921/canvas-editor';
import { ChevronDown, PenLine, Braces } from 'lucide-react';
import { bindDemoMenu } from './demo/bindMenu';
import { shellBeforeHtml } from './demo/shellBefore';
import { shellAfterHtml } from './demo/shellAfter';
import { registerEditorPlugins } from './registerEditorPlugins';
import { editorFontOptionsHtml, ensureEditorFonts } from './fonts';
import { insertSignatureHtml, pasteHtmlSource, setEditorHtml } from './pasteHtml';
import { applyChrome, documentChrome, emailChrome, type EditorChromeConfig } from './toolbarConfig';
import { SignaturePadModal } from './SignaturePadModal';
import type {
  EditorSurface,
  SaveSignatureInput,
  SignatureBlock,
  SignatureSource,
} from './types';

export type PlaceholderCatalog = Record<string, Record<string, string>>;

export interface UpwardDocumentEditorHandle {
  insertText: (text: string) => void;
  insertHtml: (html: string) => void;
  setHtml: (html: string) => void;
  getHtml: () => string;
  print: () => void;
}

export interface UpwardDocumentEditorProps {
  value: string;
  onChange?: (html: string) => void;
  mode?: EditorSurface;
  height?: number | string;
  disabled?: boolean;
  placeholder?: string;
  defaultFont?: string;
  chrome?: EditorChromeConfig;
  menubar?: boolean;
  placeholders?: PlaceholderCatalog;
  placeholderSyntax?: 'mustache' | 'bracket';
  signatures?: SignatureSource;
  autosaveKey?: string;
  onUploadImage?: (file: File) => Promise<string>;
  onError?: (message: string) => void;
  className?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function normalizeToHtml(raw: string): string {
  const content = String(raw || '');
  if (!content.trim()) return '<p></p>';
  if (/<\/?[a-z][\w:-]*(\s[^>]*)?>/i.test(content)) {
    return content;
  }
  return content
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br/>')}</p>`)
    .join('');
}

function formatToken(key: string, syntax: 'mustache' | 'bracket'): string {
  return syntax === 'bracket' ? `[${key}]` : `{{${key}}}`;
}

export const UpwardDocumentEditor = forwardRef<
  UpwardDocumentEditorHandle,
  UpwardDocumentEditorProps
>(function UpwardDocumentEditor(
  {
    value,
    onChange,
    mode = 'document',
    height = 680,
    disabled = false,
    placeholder = 'Start typing your document...',
    defaultFont = 'Inter',
    chrome,
    menubar = true,
    placeholders,
    placeholderSyntax = 'mustache',
    signatures,
    autosaveKey,
    onUploadImage,
    onError,
    className = '',
  },
  ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const lastEmittedRef = useRef<string>(value || '');
  const onChangeRef = useRef(onChange);
  const onUploadImageRef = useRef(onUploadImage);
  const onErrorRef = useRef(onError);
  const menubarWrapRef = useRef<HTMLDivElement>(null);

  onChangeRef.current = onChange;
  onUploadImageRef.current = onUploadImage;
  onErrorRef.current = onError;

  const [error, setError] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<'placeholders' | 'signatures' | null>(null);
  const [loadedSignatures, setLoadedSignatures] = useState<SignatureBlock[]>([]);
  const [loadingSigs, setLoadingSigs] = useState(false);
  const [showSignatureModal, setShowSignatureModal] = useState(false);

  const resolvedChrome: EditorChromeConfig =
    chrome ?? (mode === 'email' ? emailChrome : documentChrome);
  const chromeKey = JSON.stringify(resolvedChrome);
  const resolvedChromeRef = useRef<EditorChromeConfig>(resolvedChrome);
  resolvedChromeRef.current = resolvedChrome;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menubarWrapRef.current && !menubarWrapRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      insertText: (text: string) => {
        const editor = editorRef.current;
        if (!editor) return;
        const elements: IElement[] = [{ value: text }];
        const range = editor.command.getRange();
        if (range.startIndex < 0 && range.endIndex < 0) {
          editor.command.executeAppendElementList(elements);
        } else {
          editor.command.executeInsertElementList(elements);
        }
        const html = editor.command.getHTML().main;
        lastEmittedRef.current = html;
        onChangeRef.current?.(html);
      },
      insertHtml: (html: string) => {
        const editor = editorRef.current;
        if (!editor) return;
        insertSignatureHtml(editor, html);
        const next = editor.command.getHTML().main;
        lastEmittedRef.current = next;
        onChangeRef.current?.(next);
      },
      setHtml: (html: string) => {
        const editor = editorRef.current;
        if (!editor) return;
        const normalized = normalizeToHtml(html);
        setEditorHtml(editor, normalized);
        lastEmittedRef.current = editor.command.getHTML().main;
      },
      getHtml: () => {
        return editorRef.current?.command.getHTML().main ?? value ?? '';
      },
      print: () => {
        editorRef.current?.command.executePrint();
      },
    }),
    [value],
  );

  // Mount Canvas Editor once per surface mode / disabled / chrome config
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let cancelled = false;
    let releaseMenu = () => {};
    setError(null);

    try {
      // Populate imperative editor shell once so React re-renders never wipe
      // bindDemoMenu listeners, applyChrome visibility flags, or font labels.
      root.innerHTML = `${shellBeforeHtml}<div class="editor"></div>${shellAfterHtml}`;
      const host = root.querySelector<HTMLDivElement>('.editor');
      if (!host) {
        setError('Could not mount document editor surface');
        return;
      }

      const activeChrome = resolvedChromeRef.current;
      ensureEditorFonts();
      const fontListEl = root.querySelector('[data-editor-fonts]');
      if (fontListEl) {
        fontListEl.innerHTML = editorFontOptionsHtml();
      }
      const fontSelectLabel = root.querySelector('.menu-item__font .select');
      if (fontSelectLabel) {
        fontSelectLabel.textContent = defaultFont;
      }

      applyChrome(root, activeChrome);

      const isDocument = mode === 'document';
      const width = 794;
      const heightPx = 1123;
      const margins: [number, number, number, number] = isDocument
        ? [76, 72, 76, 72]
        : [28, 32, 28, 32];
      const innerWidth = width - margins[1] - margins[3];

      const initialHtml = normalizeToHtml(value || '');
      const parsedMain = getElementListByHTML(initialHtml, { innerWidth });
      const main: IElement[] = parsedMain.length ? parsedMain : [{ value: '' }];

      const options: IEditorOption = {
        mode: disabled ? EditorMode.READONLY : EditorMode.EDIT,
        pageMode: isDocument ? PageMode.PAGING : PageMode.CONTINUITY,
        width,
        height: heightPx,
        margins,
        scale: 1,
        pageGap: 20,
        locale: 'en',
        defaultFont,
        defaultSize: 15,
        defaultRowMargin: 1.25,
        placeholder: {
          data: placeholder,
          color: '#8a8a8a',
          opacity: 0.75,
          size: 15,
          font: defaultFont,
        },
        pageNumber: {
          disabled: !isDocument,
          format: 'Page {pageNo} of {pageCount}',
          size: 11,
          font: defaultFont,
          color: '#8a8a8a',
        },
        scrollContainerSelector: '.upward-doc-editor .ce-demo .editor',
      };

      const editor = new Editor(
        host,
        { header: [], main, footer: [] },
        options,
      );
      if (cancelled) {
        editor.destroy();
        return;
      }

      editorRef.current = editor;
      const catalogEl = root.querySelector<HTMLElement>('.catalog__main');
      registerEditorPlugins(editor, {
        catalog: activeChrome.catalog ? catalogEl : null,
        autosaveKey: autosaveKey || `upward_doc_editor_${mode}`,
      });

      editor.override.paste = (evt?: ClipboardEvent) => pasteHtmlSource(editor, evt);

      releaseMenu = bindDemoMenu(
        editor,
        {
          externalCatalog: Boolean(activeChrome.catalog),
          onUploadImage: (file) =>
            onUploadImageRef.current
              ? onUploadImageRef.current(file)
              : Promise.reject(new Error('Image upload is not configured')),
          onError: (msg) => onErrorRef.current?.(msg),
          onContentChange: () => {
            if (cancelled) return;
            const nextHtml = editor.command.getHTML().main;
            lastEmittedRef.current = nextHtml;
            onChangeRef.current?.(nextHtml);
          },
        },
        root,
      );

      lastEmittedRef.current = editor.command.getHTML().main;
    } catch (err: any) {
      if (!cancelled) {
        setError(err?.message || 'Could not initialize document editor');
      }
    }

    return () => {
      cancelled = true;
      releaseMenu();
      editorRef.current?.destroy();
      editorRef.current = null;
      root.replaceChildren();
    };
  }, [mode, disabled, defaultFont, placeholder, autosaveKey, chromeKey]);

  // Sync external value updates (switching templates, loading default, .docx import)
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (value === lastEmittedRef.current) return;
    const normalized = normalizeToHtml(value || '');
    setEditorHtml(editor, normalized);
    lastEmittedRef.current = editor.command.getHTML().main;
  }, [value]);

  const handleOpenSignatures = async () => {
    if (openMenu === 'signatures') {
      setOpenMenu(null);
      return;
    }
    setOpenMenu('signatures');
    if (!signatures) return;
    setLoadingSigs(true);
    try {
      const list = await signatures.load();
      setLoadedSignatures(list || []);
    } catch (err: any) {
      onErrorRef.current?.(err?.message || 'Failed to load signatures');
      setLoadedSignatures([]);
    } finally {
      setLoadingSigs(false);
    }
  };

  const handleDrawSignature = () => {
    setOpenMenu(null);
    setShowSignatureModal(true);
  };

  const handleSaveSignature = async (input: SaveSignatureInput): Promise<SignatureBlock> => {
    if (!signatures?.save) {
      throw new Error('Saving signatures is not configured for this view.');
    }
    const saved = await signatures.save(input);
    setLoadedSignatures((prev) => [
      saved,
      ...prev.filter((item) => item.id !== saved.id),
    ]);
    return saved;
  };

  const handleInsertSignatureHtml = (html: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    insertSignatureHtml(editor, html);
    const nextHtml = editor.command.getHTML().main;
    lastEmittedRef.current = nextHtml;
    onChangeRef.current?.(nextHtml);
  };

  const handleInsertPlaceholder = (key: string) => {
    const token = formatToken(key, placeholderSyntax);
    const editor = editorRef.current;
    if (!editor) return;
    const elements: IElement[] = [{ value: token }];
    const range = editor.command.getRange();
    if (range.startIndex < 0 && range.endIndex < 0) {
      editor.command.executeAppendElementList(elements);
    } else {
      editor.command.executeInsertElementList(elements);
    }
    const nextHtml = editor.command.getHTML().main;
    lastEmittedRef.current = nextHtml;
    onChangeRef.current?.(nextHtml);
    setOpenMenu(null);
  };

  const handleInsertSignature = (sig: SignatureBlock) => {
    const editor = editorRef.current;
    if (!editor) return;
    insertSignatureHtml(editor, sig.html);
    const nextHtml = editor.command.getHTML().main;
    lastEmittedRef.current = nextHtml;
    onChangeRef.current?.(nextHtml);
    setOpenMenu(null);
  };

  const hasPlaceholders = Boolean(placeholders && Object.keys(placeholders).length > 0);
  const showTopbar = menubar && !disabled;

  return (
    <div
      className={`upward-doc-editor ${disabled ? 'upward-doc-editor--disabled' : ''} ${className}`}
      style={{ height }}
    >
      {showTopbar && (
        <div className="upward-doc-editor__topbar" ref={menubarWrapRef}>
          <div className="upward-doc-editor__menus">
            {hasPlaceholders && (
              <div className="upward-doc-editor__menu-wrap">
                <button
                  type="button"
                  className={`upward-doc-editor__menu-btn ${
                    openMenu === 'placeholders' ? 'upward-doc-editor__menu-btn--open' : ''
                  }`}
                  onClick={() =>
                    setOpenMenu((prev) => (prev === 'placeholders' ? null : 'placeholders'))
                  }
                >
                  <Braces size={14} />
                  <span>Insert Placeholder</span>
                  <ChevronDown size={13} />
                </button>

                {openMenu === 'placeholders' && placeholders && (
                  <div className="upward-doc-editor__dropdown" style={{ minWidth: 290 }}>
                    {Object.entries(placeholders).map(([category, items]) => (
                      <div key={category}>
                        <div className="upward-doc-editor__dropdown-label">{category}</div>
                        {Object.entries(items).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            className="upward-doc-editor__dropdown-item"
                            onClick={() => handleInsertPlaceholder(key)}
                          >
                            <span>{label}</span>
                            <span className="upward-doc-editor__dropdown-token">
                              {formatToken(key, placeholderSyntax)}
                            </span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="upward-doc-editor__menu-wrap">
              <button
                type="button"
                className={`upward-doc-editor__menu-btn ${
                  openMenu === 'signatures' ? 'upward-doc-editor__menu-btn--open' : ''
                }`}
                onClick={handleOpenSignatures}
              >
                <PenLine size={14} />
                <span>Signature</span>
                <ChevronDown size={13} />
              </button>

              {openMenu === 'signatures' && (
                <div className="upward-doc-editor__dropdown">
                  <button
                    type="button"
                    className="upward-doc-editor__dropdown-item"
                    onClick={handleDrawSignature}
                  >
                    <span>Draw or create signature</span>
                  </button>
                  {signatures && (
                    <>
                      <div className="upward-doc-editor__dropdown-label">Saved Signatures</div>
                      {loadingSigs ? (
                        <div style={{ padding: '8px 10px', fontSize: 12, color: 'var(--text-muted)' }}>
                          Loading signatures...
                        </div>
                      ) : loadedSignatures.length === 0 ? (
                        <div style={{ padding: '8px 10px', fontSize: 12, color: 'var(--text-muted)' }}>
                          No saved signatures yet. Create one above to reuse across Upward PM and Alliance.
                        </div>
                      ) : (
                        loadedSignatures.map((sig) => (
                          <button
                            key={sig.id}
                            type="button"
                            className="upward-doc-editor__dropdown-item"
                            onClick={() => handleInsertSignature(sig)}
                          >
                            <span>{sig.name}</span>
                            {sig.isDefault && (
                              <span className="upward-doc-editor__dropdown-token">Default</span>
                            )}
                          </button>
                        ))
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="ce-demo" ref={rootRef} />

      <SignaturePadModal
        isOpen={showSignatureModal}
        canSave={Boolean(signatures?.save)}
        onClose={() => setShowSignatureModal(false)}
        onInsert={handleInsertSignatureHtml}
        onSave={signatures?.save ? handleSaveSignature : undefined}
        onError={(msg) => onErrorRef.current?.(msg)}
      />

      {error && <p className="upward-doc-editor__error">{error}</p>}
    </div>
  );
});
