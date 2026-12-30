export {
  UpwardDocumentEditor,
  type UpwardDocumentEditorHandle,
  type UpwardDocumentEditorProps,
  type PlaceholderCatalog,
} from './UpwardDocumentEditor';

export {
  importDocumentToHtml,
  getImportableDocumentAccept,
  type ImportDocumentResult,
} from './helpers/importDocumentToHtml';

export {
  documentChrome,
  emailChrome,
  type EditorChromeConfig,
  type EditorToolbarItem,
} from './toolbarConfig';

export type {
  EditorSurface,
  SignatureBlock,
  SignatureSource,
  SaveSignatureInput,
  LetterheadChoice,
  LetterheadMarginsPt,
} from './types';
