export type EditorFont = {
  name: string;
  fallback: 'sans-serif' | 'serif' | 'monospace';
  /** Loaded from Google Fonts. System faces are already on the computer. */
  web?: boolean;
};

/** Faces the editor can apply. Web faces are loaded before the canvas measures text. */
export const editorFonts: EditorFont[] = [
  { name: 'Calibri', fallback: 'sans-serif' },
  { name: 'Arial', fallback: 'sans-serif' },
  { name: 'Georgia', fallback: 'serif' },
  { name: 'Times New Roman', fallback: 'serif' },
  { name: 'Cambria', fallback: 'serif' },
  { name: 'Garamond', fallback: 'serif' },
  { name: 'Verdana', fallback: 'sans-serif' },
  { name: 'Tahoma', fallback: 'sans-serif' },
  { name: 'Courier New', fallback: 'monospace' },
  { name: 'Trebuchet MS', fallback: 'sans-serif' },
  { name: 'Impact', fallback: 'sans-serif' },
  { name: 'Comic Sans MS', fallback: 'sans-serif' },
  { name: 'Palatino', fallback: 'serif' },
  { name: 'Palatino Linotype', fallback: 'serif' },
  { name: 'Book Antiqua', fallback: 'serif' },
  { name: 'Helvetica', fallback: 'sans-serif' },
  { name: 'Helvetica Neue', fallback: 'sans-serif' },
  { name: 'Avenir', fallback: 'sans-serif' },
  { name: 'Avenir Next', fallback: 'sans-serif' },
  { name: 'Futura', fallback: 'sans-serif' },
  { name: 'Gill Sans', fallback: 'sans-serif' },
  { name: 'Optima', fallback: 'sans-serif' },
  { name: 'Baskerville', fallback: 'serif' },
  { name: 'Didot', fallback: 'serif' },
  { name: 'American Typewriter', fallback: 'serif' },
  { name: 'Hoefler Text', fallback: 'serif' },
  { name: 'Copperplate', fallback: 'serif' },
  { name: 'Rockwell', fallback: 'serif' },
  { name: 'Century Gothic', fallback: 'sans-serif' },
  { name: 'Franklin Gothic Medium', fallback: 'sans-serif' },
  { name: 'Segoe UI', fallback: 'sans-serif' },
  { name: 'Candara', fallback: 'sans-serif' },
  { name: 'Constantia', fallback: 'serif' },
  { name: 'Corbel', fallback: 'sans-serif' },
  { name: 'Consolas', fallback: 'monospace' },
  { name: 'Lucida Console', fallback: 'monospace' },
  { name: 'Lucida Sans Unicode', fallback: 'sans-serif' },
  { name: 'Menlo', fallback: 'monospace' },
  { name: 'Monaco', fallback: 'monospace' },
  { name: 'Geneva', fallback: 'sans-serif' },
  { name: 'Andale Mono', fallback: 'monospace' },
  { name: 'Brush Script MT', fallback: 'serif' },
  { name: 'Papyrus', fallback: 'sans-serif' },
  { name: 'Inter', fallback: 'sans-serif', web: true },
  { name: 'Roboto', fallback: 'sans-serif', web: true },
  { name: 'Open Sans', fallback: 'sans-serif', web: true },
  { name: 'Lato', fallback: 'sans-serif', web: true },
  { name: 'Montserrat', fallback: 'sans-serif', web: true },
  { name: 'Source Sans 3', fallback: 'sans-serif', web: true },
  { name: 'Nunito', fallback: 'sans-serif', web: true },
  { name: 'Nunito Sans', fallback: 'sans-serif', web: true },
  { name: 'Poppins', fallback: 'sans-serif', web: true },
  { name: 'Raleway', fallback: 'sans-serif', web: true },
  { name: 'Work Sans', fallback: 'sans-serif', web: true },
  { name: 'Mulish', fallback: 'sans-serif', web: true },
  { name: 'Karla', fallback: 'sans-serif', web: true },
  { name: 'Rubik', fallback: 'sans-serif', web: true },
  { name: 'Outfit', fallback: 'sans-serif', web: true },
  { name: 'Manrope', fallback: 'sans-serif', web: true },
  { name: 'DM Sans', fallback: 'sans-serif', web: true },
  { name: 'Figtree', fallback: 'sans-serif', web: true },
  { name: 'Plus Jakarta Sans', fallback: 'sans-serif', web: true },
  { name: 'Libre Franklin', fallback: 'sans-serif', web: true },
  { name: 'Oswald', fallback: 'sans-serif', web: true },
  { name: 'Ubuntu', fallback: 'sans-serif', web: true },
  { name: 'Arimo', fallback: 'sans-serif', web: true },
  { name: 'Carlito', fallback: 'sans-serif', web: true },
  { name: 'Fira Sans', fallback: 'sans-serif', web: true },
  { name: 'Barlow', fallback: 'sans-serif', web: true },
  { name: 'Archivo', fallback: 'sans-serif', web: true },
  { name: 'Cabin', fallback: 'sans-serif', web: true },
  { name: 'Quicksand', fallback: 'sans-serif', web: true },
  { name: 'Josefin Sans', fallback: 'sans-serif', web: true },
  { name: 'Public Sans', fallback: 'sans-serif', web: true },
  { name: 'Atkinson Hyperlegible', fallback: 'sans-serif', web: true },
  { name: 'Lexend', fallback: 'sans-serif', web: true },
  { name: 'Space Grotesk', fallback: 'sans-serif', web: true },
  { name: 'Sora', fallback: 'sans-serif', web: true },
  { name: 'Be Vietnam Pro', fallback: 'sans-serif', web: true },
  { name: 'Red Hat Text', fallback: 'sans-serif', web: true },
  { name: 'Albert Sans', fallback: 'sans-serif', web: true },
  { name: 'Onest', fallback: 'sans-serif', web: true },
  { name: 'Instrument Sans', fallback: 'sans-serif', web: true },
  { name: 'PT Sans', fallback: 'sans-serif', web: true },
  { name: 'Noto Sans', fallback: 'sans-serif', web: true },
  { name: 'IBM Plex Sans', fallback: 'sans-serif', web: true },
  { name: 'Merriweather', fallback: 'serif', web: true },
  { name: 'Playfair Display', fallback: 'serif', web: true },
  { name: 'Lora', fallback: 'serif', web: true },
  { name: 'Libre Baskerville', fallback: 'serif', web: true },
  { name: 'PT Serif', fallback: 'serif', web: true },
  { name: 'Noto Serif', fallback: 'serif', web: true },
  { name: 'Roboto Slab', fallback: 'serif', web: true },
  { name: 'Source Serif 4', fallback: 'serif', web: true },
  { name: 'EB Garamond', fallback: 'serif', web: true },
  { name: 'Crimson Pro', fallback: 'serif', web: true },
  { name: 'Tinos', fallback: 'serif', web: true },
  { name: 'Caladea', fallback: 'serif', web: true },
  { name: 'Libre Caslon Text', fallback: 'serif', web: true },
  { name: 'Cormorant Garamond', fallback: 'serif', web: true },
  { name: 'Spectral', fallback: 'serif', web: true },
  { name: 'Cardo', fallback: 'serif', web: true },
  { name: 'Vollkorn', fallback: 'serif', web: true },
  { name: 'Alegreya', fallback: 'serif', web: true },
  { name: 'Newsreader', fallback: 'serif', web: true },
  { name: 'Fraunces', fallback: 'serif', web: true },
  { name: 'Literata', fallback: 'serif', web: true },
  { name: 'Bitter', fallback: 'serif', web: true },
  { name: 'Domine', fallback: 'serif', web: true },
  { name: 'IBM Plex Serif', fallback: 'serif', web: true },
  { name: 'Gelasio', fallback: 'serif', web: true },
  { name: 'Neuton', fallback: 'serif', web: true },
  { name: 'Old Standard TT', fallback: 'serif', web: true },
  { name: 'Roboto Mono', fallback: 'monospace', web: true },
  { name: 'Source Code Pro', fallback: 'monospace', web: true },
  { name: 'Inconsolata', fallback: 'monospace', web: true },
  { name: 'JetBrains Mono', fallback: 'monospace', web: true },
  { name: 'IBM Plex Mono', fallback: 'monospace', web: true },
  { name: 'Fira Code', fallback: 'monospace', web: true },
  { name: 'Space Mono', fallback: 'monospace', web: true },
  { name: 'Cousine', fallback: 'monospace', web: true },
  { name: 'Red Hat Mono', fallback: 'monospace', web: true },
  { name: 'Ubuntu Mono', fallback: 'monospace', web: true },
];

editorFonts.sort((a, b) => a.name.localeCompare(b.name));

function familyCss(font: EditorFont) {
  const quoted = font.name.includes(' ') ? `'${font.name}'` : font.name;
  return `${quoted},${font.fallback}`;
}

export function editorFontOptionsHtml() {
  return editorFonts
    .map(
      (font) =>
        `<li data-family="${font.name}" style="font-family:${familyCss(font)};">${font.name}</li>`
    )
    .join('');
}

export function editorFontMenuButtons(item: (label: string, action: string) => string) {
  return editorFonts
    .map((font) =>
      item(font.name, `font-${font.name}`).replace(
        'class="ce-menubar__name"',
        `class="ce-menubar__name" style="font-family:${familyCss(font)}"`
      )
    )
    .join('');
}

/** Add the web-font stylesheet once. Split so the request stays within URL limits. */
export function ensureEditorFonts() {
  if (document.getElementById('ce-editor-fonts')) return;
  const families = editorFonts.filter((font) => font.web).map((font) => `family=${encodeURIComponent(font.name)}`);
  const midpoint = Math.ceil(families.length / 2);
  [families.slice(0, midpoint), families.slice(midpoint)].forEach((group, index) => {
    const link = document.createElement('link');
    link.id = index === 0 ? 'ce-editor-fonts' : 'ce-editor-fonts-2';
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${group.join('&')}&display=swap`;
    document.head.append(link);
  });
}
