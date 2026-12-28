import Editor, { ElementType, getElementListByHTML } from '@hufe921/canvas-editor';
import type { IElement } from '@hufe921/canvas-editor';

function editorInnerWidth(editor: Editor) {
  const options = editor.command.getOptions();
  const margins = options.margins ?? [100, 120, 100, 120];
  const width = options.width ?? 794;
  return Math.max(1, width - Number(margins[1]) - Number(margins[3]));
}

function pastedImage(img: HTMLImageElement): IElement | null {
  const src = img.getAttribute('src')?.trim() || '';
  const width = Number(img.getAttribute('width')) || Math.round(parseFloat(img.style.width)) || 0;
  const height = Number(img.getAttribute('height')) || Math.round(parseFloat(img.style.height)) || 0;
  if (!src || !width || !height) return null;
  return { type: ElementType.IMAGE, value: src, width, height };
}

function escapeHtml(text: string) {
  return text.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char] ?? char);
}

/** The editor reads size, colour, and weight from HTML, and ignores font-family. */
function fontName(element: HTMLElement | null) {
  const family = element?.style.fontFamily || '';
  return family.split(',')[0].replace(/["']/g, '').trim();
}

function paintFont(elements: IElement[], font: string) {
  if (!font) return elements;
  elements.forEach((element) => {
    if (element.valueList) paintFont(element.valueList, font);
    if (!element.font && element.type !== ElementType.IMAGE && element.type !== ElementType.TABLE) {
      element.font = font;
    }
  });
  return elements;
}

function nodeToElements(node: Node, innerWidth: number): IElement[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? '';
    if (!text) return [];
    const parent = node.parentElement;
    const inline = parent && /^(EM|I|STRONG|B|U|SPAN|SUB|SUP|FONT)$/i.test(parent.tagName);
    const tag = inline ? parent.tagName.toLowerCase() : 'span';
    const style = parent?.getAttribute('style');
    const styleAttr = style ? ` style="${style.replace(/"/g, '&quot;')}"` : '';
    const html = `<${tag}${styleAttr}>${escapeHtml(text)}</${tag}>`;
    return paintFont(getElementListByHTML(html, { innerWidth }), fontName(parent));
  }
  if (!(node instanceof HTMLElement) || node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return [];
  if (node.tagName === 'BR') return [{ value: '\n' }];
  if (node.tagName === 'IMG') {
    const image = pastedImage(node as HTMLImageElement);
    return image ? [image] : [];
  }
  if (node.tagName === 'A') {
    const url = node.getAttribute('href')?.trim() || '';
    const valueList = [...node.childNodes].flatMap((child) => nodeToElements(child, innerWidth));
    if (!url || !valueList.length) return valueList;
    return [{ type: ElementType.HYPERLINK, value: '', url, valueList }];
  }
  const keepsFont = /font-family\s*:/i.test(node.getAttribute('style') || '') || /font-family\s*:/i.test(node.innerHTML);
  if (!node.querySelector('img') && !keepsFont) return getElementListByHTML(node.outerHTML, { innerWidth });
  const children = [...node.childNodes].flatMap((child) => nodeToElements(child, innerWidth));
  if (/^(P|DIV|H[1-6]|LI|BLOCKQUOTE|TR)$/i.test(node.tagName)) children.push({ value: '\n' });
  return children;
}

export function elementsFromHtml(html: string, innerWidth: number) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return [...doc.body.childNodes].flatMap((node) => nodeToElements(node, innerWidth));
}

export function insertSignatureHtml(editor: Editor, html: string) {
  const elements = elementsFromHtml(html, editorInnerWidth(editor));
  if (!elements.length) return;
  const { startIndex, endIndex } = editor.command.getRange();
  if (startIndex < 0 && endIndex < 0) editor.command.executeAppendElementList(elements);
  else editor.command.executeInsertElementList(elements);
}

function htmlSource(text: string) {
  const source = text.trim();
  if (!/^<\/?[a-z][\w:-]*\b/i.test(source)) return '';
  const body = new DOMParser().parseFromString(source, 'text/html').body;
  if (!body.children.length || (body.textContent ?? '') === source) return '';
  return source;
}

export function pasteHtmlSource(editor: Editor, event?: ClipboardEvent) {
  const plain = event?.clipboardData?.getData('text/plain') ?? '';
  const html = event?.clipboardData?.getData('text/html') ?? '';
  const source = htmlSource(plain) || (/<img\b/i.test(html) ? html : '');
  if (!source) return { preventDefault: false };
  const elements = elementsFromHtml(source, editorInnerWidth(editor));
  if (!elements.length) return { preventDefault: false };
  editor.command.executeInsertElementList(elements);
  return { preventDefault: true };
}

export function setEditorHtml(editor: Editor, html: string) {
  const innerWidth = editorInnerWidth(editor);
  const main = getElementListByHTML(html, { innerWidth });
  editor.command.executeSetValue({
    header: [{ value: '' }],
    main: main.length ? main : elementsFromHtml(html, innerWidth),
    footer: [{ value: '' }],
  });
}
