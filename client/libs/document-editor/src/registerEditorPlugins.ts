import type Editor from '@hufe921/canvas-editor';
import autosavePlugin from '@hufe921/canvas-editor-plugin-autosave';
import casePlugin from '@hufe921/canvas-editor-plugin-case';
import catalogPlugin from '@hufe921/canvas-editor-plugin-catalog';
import codeblockPlugin from '@hufe921/canvas-editor-plugin-codeblock';
import docxPlugin from '@hufe921/canvas-editor-plugin-docx';
import findReplacePlugin from '@hufe921/canvas-editor-plugin-find-replace';
import floatingToolbarPlugin from '@hufe921/canvas-editor-plugin-floating-toolbar';
import formulaPlugin from '@hufe921/canvas-editor-plugin-formula';
import mentionPlugin from '@hufe921/canvas-editor-plugin-mention';
import signaturePlugin from '@hufe921/canvas-editor-plugin-signature';
import specialCharactersPlugin from '@hufe921/canvas-editor-plugin-special-characters';

const mentionList = [
  { id: 'tenant', name: 'Tenant' },
  { id: 'landlord', name: 'Landlord' },
  { id: 'manager', name: 'Property manager' },
];

/** The library throws when the caret index has no laid-out position yet. */
function keepRangeContextSafe(editor: Editor) {
  const command = editor.command;
  const read = command.getRangeContext.bind(command);
  command.getRangeContext = () => {
    try {
      return read();
    } catch {
      return null;
    }
  };
}

const specialCharacterLabels: Record<string, string> = {
  常用符号: 'Common',
  数学符号: 'Math',
  希腊字母: 'Greek',
  单位符号: 'Units',
  数字序号: 'Numbers',
  箭头符号: 'Arrows',
  图形符号: 'Shapes',
  标点符号: 'Punctuation',
  拼音注音: 'Pinyin',
};

/** The plugin draws Chinese category names and matches them to its selection. */
function translateSpecialCharacters() {
  const title = document.querySelector<HTMLElement>('.ce-special-characters-title');
  if (!title || title.dataset.translated) return;
  title.dataset.translated = '1';
  title.textContent = 'Special characters';
  const apply = () => {
    document.querySelectorAll<HTMLElement>('.ce-special-characters-sidebar-item').forEach((item) => {
      const key = item.dataset.category || item.textContent || '';
      item.dataset.category = key;
      if (specialCharacterLabels[key]) item.textContent = specialCharacterLabels[key];
    });
    document.querySelectorAll<HTMLElement>('.ce-special-characters-char-btn').forEach((button) => {
      if (/[\u4e00-\u9fff]/.test(button.title)) button.removeAttribute('title');
    });
  };
  apply();
  document.querySelectorAll<HTMLElement>('.ce-special-characters-sidebar-item').forEach((item) => {
    const original = item.onclick;
    item.onclick = (event) => {
      original?.call(item, event);
      apply();
      const selected = item.dataset.category;
      document.querySelectorAll<HTMLElement>('.ce-special-characters-sidebar-item').forEach((node) => {
        node.classList.toggle('active', node.dataset.category === selected);
      });
    };
  });
}

export function registerEditorPlugins(
  editor: Editor,
  options: { catalog: HTMLElement | null; autosaveKey: string }
) {
  keepRangeContextSafe(editor);
  editor.use(docxPlugin);
  editor.use(findReplacePlugin);
  editor.use(mentionPlugin, { dataList: mentionList });
  editor.use(autosavePlugin, {
    key: options.autosaveKey,
    delay: 1000,
    autoRestore: false,
  });
  if (options.catalog) {
    editor.use(catalogPlugin, { container: options.catalog, locale: 'en' });
  }
  editor.use(formulaPlugin, { locale: 'en' });
  editor.use(signaturePlugin, { locale: 'en' });
  editor.use(codeblockPlugin);
  editor.use(casePlugin);
  editor.use(specialCharactersPlugin);
  const openSpecialCharacters = editor.command.executeOpenSpecialCharactersDialog.bind(editor.command);
  editor.command.executeOpenSpecialCharactersDialog = () => {
    openSpecialCharacters();
    translateSpecialCharacters();
  };
  editor.use(floatingToolbarPlugin);
  editor.command.getContainer().querySelector('.ce-floating-toolbar')?.classList.add('hide');
}
