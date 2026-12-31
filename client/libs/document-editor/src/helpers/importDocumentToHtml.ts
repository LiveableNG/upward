import mammoth from 'mammoth';

export type ImportDocumentResult = {
  html: string;
  editable: boolean;
  fileName: string;
  warning?: string;
};

const importDocxToHtml = async (file: File): Promise<ImportDocumentResult> => {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      styleMap: [
        "p[style-name='Heading 1'] => h1:fresh",
        "p[style-name='Heading 2'] => h2:fresh",
        "p[style-name='Heading 3'] => h3:fresh",
      ],
    }
  );

  if (result.messages.length > 0) {
    console.warn('DOCX import warnings:', result.messages);
  }

  return {
    html: `<div class="mammoth page">${result.value}</div>`,
    editable: true,
    fileName: file.name,
  };
};

export const getImportableDocumentAccept = (): string =>
  '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const importDocumentToHtml = async (file: File): Promise<ImportDocumentResult> => {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (extension === 'doc') {
    throw new Error('Legacy .doc files are not supported. Please save the file as .docx and try again.');
  }

  if (extension === 'docx') {
    return importDocxToHtml(file);
  }

  throw new Error('Unsupported file type. Please upload a .docx file.');
};
