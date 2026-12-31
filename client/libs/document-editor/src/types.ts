export type EditorSurface = 'document' | 'email';

/** A saved signature the host can insert. The editor does not know where it is stored. */
export type SignatureBlock = {
  id: string;
  name: string;
  html: string;
  isDefault?: boolean;
  autoInsert?: boolean;
};

export type SaveSignatureInput =
  | { name: string; type: 'pad' | 'upload'; base64Data: string; contentType: string }
  | { name: string; type: 'digital'; content: string };

/** Host-provided signatures. Omit this and Insert → Signature stays the drawing pad. */
export type SignatureSource = {
  load: () => Promise<SignatureBlock[]>;
  save?: (input: SaveSignatureInput) => Promise<SignatureBlock>;
  /** Opened in a new tab from the signature menu. */
  createHref?: string;
};

/** One stationery design the host can offer. Margins are PDF points. */
export type LetterheadChoice = {
  id: string;
  name: string;
  isDefault?: boolean;
  firstImage?: string;
  continuationImage?: string;
  /** Later pages keep the first page artwork and margin box. */
  reuseFirstPage: boolean;
  margins: LetterheadMarginsPt;
  continuationMargins: LetterheadMarginsPt;
};

/** A template the host can open. The editor does not know where it is stored. */
export type DocumentTemplateChoice = {
  id: string;
  name: string;
};

/** A document type required when a template is saved. */
export type DocumentTemplateType = {
  id: string;
  name: string;
};

/** A template opened for editing, with its tokens still in the HTML. */
export type TemplateDocument = {
  html: string;
  name: string;
  documentTypeId: string;
};

/** What File → Save template hands the host. */
export type TemplateDraft = {
  id: string | null;
  name: string;
  html: string;
  documentTypeId: string;
};

/** The template after it has been stored. */
export type SavedDocumentTemplate = {
  id: string;
  name: string;
  documentTypeId: string;
};

/** One person a template can be filled for. */
export type DocumentRecipient = {
  id: string;
  name: string;
  detail?: string;
  unitId?: string;
  kind: 'tenant' | 'landlord';
};

/** A person typed in for send, not chosen from tenants or landlords. */
export type NewDocumentRecipient = {
  name: string;
  email: string;
  phone?: string;
};

/** What File → Send document or File → Save hands the host. */
export type SendDocumentRequest = {
  html: string;
  /** Current letter, read when the send actually happens. */
  readHtml?: () => string;
  /** Painted pages, so a PDF keeps the fonts and layout on screen. */
  readPages?: () => Promise<string[]>;
  /** Show the letterhead while sending as PDF. Hiding it restores the normal page margins. */
  setLetterheadPreview?: (on: boolean) => void | Promise<void>;
  intent: 'send' | 'draft';
  /** Set from the Send document submenu. Empty when saving a draft. */
  as: 'email' | 'pdf' | 'whatsapp' | '';
  /** Set when the letter was opened from a template. */
  templateId: string | null;
  /** Set when a tenant or landlord was already chosen for that template. */
  recipient: DocumentRecipient | null;
  /** Prefill for a new recipient, such as the work-order vendor. */
  newRecipient?: NewDocumentRecipient | null;
  /** Set when the letter was opened from a work order. */
  workOrderId?: string | null;
  /** Work order number for download names when sending a vendor letter. */
  workOrderNumber?: string | null;
};

/**
 * Host-provided templates. Omit this and File → New document has no template list.
 * Filling a recipient replaces the open letter. It does not navigate.
 */
export type TemplateSource = {
  load: () => Promise<DocumentTemplateChoice[]>;
  /** HTML with tokens still in place. */
  read: (id: string) => Promise<string>;
  /** The template as stored, including its name and type, with tokens still in place. */
  readDocument: (id: string) => Promise<TemplateDocument>;
  /** Types the host requires before a template can be saved. */
  types: () => Promise<DocumentTemplateType[]>;
  /** Create or update the open template. The HTML still contains tokens. */
  save: (draft: TemplateDraft) => Promise<SavedDocumentTemplate>;
  /** The same template, with tokens replaced for one tenant or landlord. */
  readForRecipient: (id: string, recipient: DocumentRecipient) => Promise<string>;
  /** The same template, with work-order and vendor tokens filled. */
  readForWorkOrder: (id: string, workOrderId: string) => Promise<string>;
  searchTenants: (query: string) => Promise<DocumentRecipient[]>;
  searchLandlords: (query: string) => Promise<DocumentRecipient[]>;
};

/** Host-provided letterheads. Omit this and the editor has no letterhead menu. */
export type LetterheadSource = {
  load: () => Promise<LetterheadChoice[]>;
  /** Opened in a new tab from the letterhead menu. */
  createHref?: string;
};

/** Safe-area insets in PDF points, matching gt_company_letterheads.template_config. */
export type LetterheadMarginsPt = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type LetterheadInput = {
  /** Same-origin URL or object URL of the stationery PDF. */
  pdfUrl: string;
  pageCount: number;
  /** When the PDF has one page, false means later letter pages stay blank. */
  reuseFirstPageOnContinuation: boolean;
  firstPage: LetterheadMarginsPt;
  continuationPage: LetterheadMarginsPt;
};

export type HtmlCompatibilityReport = {
  sourceTokens: string[];
  exportedTokens: string[];
  missingTokens: string[];
  addedTokens: string[];
  sourceTextLength: number;
  exportedTextLength: number;
  textMatches: boolean;
  notes: string[];
};
