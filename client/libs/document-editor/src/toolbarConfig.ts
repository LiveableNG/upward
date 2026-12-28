/** Buttons in the icon toolbar. Names match `menu-item__*` in the editor shell. */
export type EditorToolbarItem =
  | 'undo'
  | 'redo'
  | 'painter'
  | 'format'
  | 'font'
  | 'size'
  | 'size-add'
  | 'size-minus'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikeout'
  | 'superscript'
  | 'subscript'
  | 'color'
  | 'highlight'
  | 'title'
  | 'left'
  | 'center'
  | 'right'
  | 'alignment'
  | 'justify'
  | 'row-margin'
  | 'spacing'
  | 'list'
  | 'table'
  | 'image'
  | 'hyperlink'
  | 'separator'
  | 'watermark'
  | 'codeblock'
  | 'page-break'
  | 'control'
  | 'checkbox'
  | 'radio'
  | 'latex'
  | 'date'
  | 'block'
  | 'search'
  | 'print';

export type EditorChromeConfig = {
  /** The File / Edit / View / Insert / Format row above the icons. */
  menuBar: boolean;
  toolbar: EditorToolbarItem[];
  catalog: boolean;
  footer: boolean;
};

const documentToolbar: EditorToolbarItem[] = [
  'undo',
  'redo',
  'painter',
  'format',
  'font',
  'size',
  'size-add',
  'size-minus',
  'bold',
  'italic',
  'underline',
  'strikeout',
  'superscript',
  'subscript',
  'color',
  'highlight',
  'title',
  'left',
  'center',
  'right',
  'alignment',
  'justify',
  'row-margin',
  'spacing',
  'list',
  'table',
  'image',
  'hyperlink',
  'separator',
  'watermark',
  'codeblock',
  'page-break',
  'control',
  'checkbox',
  'radio',
  'latex',
  'date',
  'block',
  'search',
  'print',
];

/** Full letter editor: menu row, wrapping toolbar, headings list, page footer. */
export const documentChrome: EditorChromeConfig = {
  menuBar: true,
  toolbar: documentToolbar,
  catalog: true,
  footer: true,
};

/** Email body: a short wrapping toolbar. No page furniture. */
export const emailChrome: EditorChromeConfig = {
  menuBar: false,
  toolbar: [
    'undo',
    'redo',
    'font',
    'size',
    'bold',
    'italic',
    'underline',
    'color',
    'list',
    'hyperlink',
    'search',
  ],
  catalog: false,
  footer: false,
};

function controlId(el: Element): string | null {
  for (const cls of el.classList) {
    if (!cls.startsWith('menu-item__')) continue;
    return cls.slice('menu-item__'.length).split('__')[0];
  }
  return null;
}

/** Show only the buttons in `config`, and drop empty groups. */
export function applyChrome(root: HTMLElement, config: EditorChromeConfig) {
  const enabled = new Set<string>(config.toolbar);
  const menu = root.querySelector<HTMLElement>('.menu');
  if (menu) {
    menu.querySelectorAll<HTMLElement>(':scope > .menu-item').forEach((group) => {
      let any = false;
      group.querySelectorAll<HTMLElement>(':scope > div').forEach((child) => {
        const id = controlId(child);
        if (!id) return;
        const show = enabled.has(id);
        child.classList.toggle('is-hidden', !show);
        if (show) any = true;
      });
      group.classList.toggle('is-hidden', !any);
    });

    const kids = [...menu.children];
    kids.forEach((el, index) => {
      if (!(el instanceof HTMLElement) || !el.classList.contains('menu-divider')) return;
      const prev = kids
        .slice(0, index)
        .reverse()
        .find((node) => node instanceof HTMLElement && node.classList.contains('menu-item'));
      const next = kids
        .slice(index + 1)
        .find((node) => node instanceof HTMLElement && node.classList.contains('menu-item'));
      const orphan =
        !(prev instanceof HTMLElement) ||
        prev.classList.contains('is-hidden') ||
        !(next instanceof HTMLElement) ||
        next.classList.contains('is-hidden');
      el.classList.toggle('is-hidden', orphan);
    });
  }

  root.querySelector('.catalog')?.classList.toggle('is-hidden', !config.catalog);
  root.querySelector('.footer')?.classList.toggle('is-hidden', !config.footer);
  root.querySelector('.comment')?.classList.add('is-hidden');
  root.querySelector('.comment-line-toggle')?.classList.add('is-hidden');
  root.querySelector('.spellcheck')?.classList.add('is-hidden');

  let body = root.querySelector<HTMLElement>('.ce-body');
  if (!body) {
    body = document.createElement('div');
    body.className = 'ce-body';
    const editor = root.querySelector('.editor');
    const catalog = root.querySelector('.catalog');
    if (editor) {
      editor.before(body);
      if (catalog) body.append(catalog);
      body.append(editor);
    }
  }
}
