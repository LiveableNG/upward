import Editor, {
  BackendType,
  BlockType,
  CheckboxMarkType,
  Command,
  ControlState,
  ControlType,
  EditorMode,
  EditorZone,
  ElementType,
  IBlock,
  ICatalogItem,
  IElement,
  ITabStop,
  KeyMap,
  ListStyle,
  ListType,
  PageMode,
  PaperDirection,
  RowFlex,
  TabStopLeader,
  TabStopType,
  TextDecorationStyle,
  TitleLevel,
  splitText
} from '@hufe921/canvas-editor'
import { Dialog } from './components/dialog/Dialog'
import { debounce, nextTick, scrollIntoView } from './utils'

type CommentItem = {
  id: string
  content: string
  userName: string
  rangeText: string
  createdDate: string
}

const commentList: CommentItem[] = []

export type DemoMenuHooks = {
  onContentChange?: () => void
  /** The catalog plugin owns the headings list. */
  externalCatalog?: boolean
  onUploadImage?: (file: File) => Promise<string>
  onError?: (message: string) => void
}

export function bindDemoMenu(instance: Editor, hooks: DemoMenuHooks = {}, surface?: Element | null) {
  const root = surface ?? document.querySelector('.ce-demo')
  if (!root) throw new Error('Editor menu is not on the page.')
  const menuRoot = root
  const cleanups: Array<() => void> = []
  const listen = (
    target: Window | Document,
    type: string,
    fn: EventListener,
    options?: boolean | AddEventListenerOptions
  ) => {
    target.addEventListener(type, fn, options)
    cleanups.push(() => target.removeEventListener(type, fn, options))
  }
  const isApple =
    typeof navigator !== 'undefined' && /Mac OS X/.test(navigator.userAgent)

  const placeOpenPanels = () => {
    menuRoot
      .querySelectorAll<HTMLElement>('.menu .options, .menu-item__table__collapse')
      .forEach(panel => {
        const open =
          panel.classList.contains('visible') || panel.style.display === 'block'
        if (!open) return
        panel.style.left = '0px'
        panel.style.right = 'auto'
        if (panel.getBoundingClientRect().right > window.innerWidth - 8) {
          panel.style.left = 'auto'
          panel.style.right = '0px'
        }
      })
  }
  const toolbar = menuRoot.querySelector('.menu')
  const onToolbarClick = () => requestAnimationFrame(placeOpenPanels)
  toolbar?.addEventListener('click', onToolbarClick)
  cleanups.push(() => toolbar?.removeEventListener('click', onToolbarClick))

  // 菜单弹窗销毁
  listen(window, 
    'click',
    evt => {
      const visibleDom = menuRoot.querySelector('.visible')
      if (visibleDom && !visibleDom.contains(<Node>evt.target)) {
        visibleDom.classList.remove('visible')
      }
      const tablePop = menuRoot.querySelector<HTMLElement>('.menu-item__table__collapse')
      const target = <HTMLElement>evt.target
      if (
        tablePop &&
        tablePop.style.display === 'block' &&
        !tablePop.contains(target) &&
        !target.closest('.menu-item__table')
      ) {
        tablePop.style.display = 'none'
      }
    },
    {
      capture: true
    }
  )

  // 2. | 撤销 | 重做 | 格式刷 | 清除格式 |
  const undoDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__undo')!
  undoDom.title = `Undo (${isApple ? '⌘' : 'Ctrl'}+Z)`
  undoDom.onclick = function () {
    console.log('undo')
    instance.command.executeUndo()
  }

  const redoDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__redo')!
  redoDom.title = `Redo (${isApple ? '⌘' : 'Ctrl'}+Y)`
  redoDom.onclick = function () {
    console.log('redo')
    instance.command.executeRedo()
  }

  const painterDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__painter'
  )!

  let isFirstClick = true
  let painterTimeout: number
  painterDom.onclick = function () {
    if (isFirstClick) {
      isFirstClick = false
      painterTimeout = window.setTimeout(() => {
        console.log('painter-click')
        isFirstClick = true
        instance.command.executePainter({
          isDblclick: false
        })
      }, 200)
    } else {
      window.clearTimeout(painterTimeout)
    }
  }

  painterDom.ondblclick = function () {
    console.log('painter-dblclick')
    isFirstClick = true
    window.clearTimeout(painterTimeout)
    instance.command.executePainter({
      isDblclick: true
    })
  }

  menuRoot.querySelector<HTMLDivElement>('.menu-item__format')!.onclick =
    function () {
      console.log('format')
      instance.command.executeFormat()
    }

  // 3. | 字体 | 字体变大 | 字体变小 | 加粗 | 斜体 | Underline | Delete线 | 上标 | 下标 | 字体Color | 背景色 |
  const fontDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__font')!
  const fontSelectDom = fontDom.querySelector<HTMLDivElement>('.select')!
  const fontOptionDom = fontDom.querySelector<HTMLDivElement>('.options')!
  fontDom.onclick = function () {
    console.log('font')
    fontOptionDom.classList.toggle('visible')
  }
  fontOptionDom.onclick = function (evt) {
    evt.stopPropagation()
    const li = (evt.target as HTMLElement).closest('li')
    const family = li?.dataset.family
    if (!family) return
    instance.command.executeFont(family)
    fontSelectDom.innerText = li?.textContent?.trim() || family
    fontOptionDom.classList.remove('visible')
  }

  const sizeSetDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__size')!
  const sizeSelectDom = sizeSetDom.querySelector<HTMLDivElement>('.select')!
  const sizeOptionDom = sizeSetDom.querySelector<HTMLDivElement>('.options')!
  sizeSetDom.title = `Font size`
  sizeSetDom.onclick = function () {
    console.log('size')
    sizeOptionDom.classList.toggle('visible')
  }
  sizeOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    instance.command.executeSize(Number(li.dataset.size!))
  }

  const sizeAddDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__size-add'
  )!
  sizeAddDom.title = `Increase font size (${isApple ? '⌘' : 'Ctrl'}+[)`
  sizeAddDom.onclick = function () {
    console.log('size-add')
    instance.command.executeSizeAdd()
  }

  const sizeMinusDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__size-minus'
  )!
  sizeMinusDom.title = `Decrease font size (${isApple ? '⌘' : 'Ctrl'}+])`
  sizeMinusDom.onclick = function () {
    console.log('size-minus')
    instance.command.executeSizeMinus()
  }

  const boldDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__bold')!
  boldDom.title = `Bold (${isApple ? '⌘' : 'Ctrl'}+B)`
  boldDom.onclick = function () {
    console.log('bold')
    instance.command.executeBold()
  }

  const italicDom =
    menuRoot.querySelector<HTMLDivElement>('.menu-item__italic')!
  italicDom.title = `Italic (${isApple ? '⌘' : 'Ctrl'}+I)`
  italicDom.onclick = function () {
    console.log('italic')
    instance.command.executeItalic()
  }

  const underlineDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__underline'
  )!
  underlineDom.title = `Underline (${isApple ? '⌘' : 'Ctrl'}+U)`
  const underlineOptionDom =
    underlineDom.querySelector<HTMLDivElement>('.options')!
  underlineDom.querySelector<HTMLSpanElement>('.select')!.onclick =
    function () {
      underlineOptionDom.classList.toggle('visible')
    }
  underlineDom.querySelector<HTMLElement>('i')!.onclick = function () {
    console.log('underline')
    instance.command.executeUnderline()
    underlineOptionDom.classList.remove('visible')
  }
  underlineDom.querySelector<HTMLUListElement>('ul')!.onmousedown = function (
    evt
  ) {
    const li = evt.target as HTMLLIElement
    const decorationStyle = <TextDecorationStyle>li.dataset.decorationStyle
    instance.command.executeUnderline({
      style: decorationStyle
    })
    underlineOptionDom.classList.remove('visible')
  }

  const strikeoutDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__strikeout'
  )!
  strikeoutDom.onclick = function () {
    console.log('strikeout')
    instance.command.executeStrikeout()
  }

  const superscriptDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__superscript'
  )!
  superscriptDom.title = `Superscript (${isApple ? '⌘' : 'Ctrl'}+Shift+,)`
  superscriptDom.onclick = function () {
    console.log('superscript')
    instance.command.executeSuperscript()
  }

  const subscriptDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__subscript'
  )!
  subscriptDom.title = `Subscript (${isApple ? '⌘' : 'Ctrl'}+Shift+.)`
  subscriptDom.onclick = function () {
    console.log('subscript')
    instance.command.executeSubscript()
  }

  const colorControlDom = menuRoot.querySelector<HTMLInputElement>('#color')!
  colorControlDom.oninput = function () {
    instance.command.executeColor(colorControlDom.value)
  }
  const colorDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__color')!
  const colorSpanDom = colorDom.querySelector('span')!
  colorDom.onclick = function () {
    console.log('color')
    colorControlDom.click()
  }

  const highlightControlDom =
    menuRoot.querySelector<HTMLInputElement>('#highlight')!
  highlightControlDom.oninput = function () {
    instance.command.executeHighlight(highlightControlDom.value)
  }
  const highlightDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__highlight'
  )!
  const highlightSpanDom = highlightDom.querySelector('span')!
  highlightDom.onclick = function () {
    console.log('highlight')
    highlightControlDom?.click()
  }

  const titleDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__title')!
  const titleSelectDom = titleDom.querySelector<HTMLDivElement>('.select')!
  const titleOptionDom = titleDom.querySelector<HTMLDivElement>('.options')!
  titleOptionDom.querySelectorAll('li').forEach((li, index) => {
    li.title = `Ctrl+${isApple ? 'Option' : 'Alt'}+${index}`
  })

  titleDom.onclick = function () {
    console.log('title')
    titleOptionDom.classList.toggle('visible')
  }
  titleOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    const level = <TitleLevel>li.dataset.level
    instance.command.executeTitle(level || null)
  }

  const leftDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__left')!
  leftDom.title = `Align left (${isApple ? '⌘' : 'Ctrl'}+L)`
  leftDom.onclick = function () {
    console.log('left')
    instance.command.executeRowFlex(RowFlex.LEFT)
  }

  const centerDom =
    menuRoot.querySelector<HTMLDivElement>('.menu-item__center')!
  centerDom.title = `Center (${isApple ? '⌘' : 'Ctrl'}+E)`
  centerDom.onclick = function () {
    console.log('center')
    instance.command.executeRowFlex(RowFlex.CENTER)
  }

  const rightDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__right')!
  rightDom.title = `Align right (${isApple ? '⌘' : 'Ctrl'}+R)`
  rightDom.onclick = function () {
    console.log('right')
    instance.command.executeRowFlex(RowFlex.RIGHT)
  }

  const alignmentDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__alignment'
  )!
  alignmentDom.title = `Justify (${isApple ? '⌘' : 'Ctrl'}+J)`
  alignmentDom.onclick = function () {
    console.log('alignment')
    instance.command.executeRowFlex(RowFlex.ALIGNMENT)
  }

  const justifyDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__justify'
  )!
  justifyDom.title = `Distribute (${isApple ? '⌘' : 'Ctrl'}+Shift+J)`
  justifyDom.onclick = function () {
    console.log('justify')
    instance.command.executeRowFlex(RowFlex.JUSTIFY)
  }

  const rowMarginDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__row-margin'
  )!
  const rowOptionDom = rowMarginDom.querySelector<HTMLDivElement>('.options')!
  rowMarginDom.onclick = function () {
    console.log('row-margin')
    rowOptionDom.classList.toggle('visible')
  }
  rowOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    instance.command.executeRowMargin(Number(li.dataset.rowmargin!))
  }

  const spacingDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__spacing'
  )!
  const spacingIconDom = spacingDom.querySelector<HTMLElement>('i')!
  const spacingOptionDom = spacingDom.querySelector<HTMLDivElement>('.options')!
  const spacingBeforeInputDom =
    spacingOptionDom.querySelector<HTMLInputElement>(
      '[data-spacingbefore-input]'
    )!
  const spacingAfterInputDom = spacingOptionDom.querySelector<HTMLInputElement>(
    '[data-spacingafter-input]'
  )!
  spacingIconDom.onclick = function () {
    console.log('spacing')
    const isVisible = spacingOptionDom.classList.toggle('visible')
    if (isVisible) renderTabStopRows(latestTabStops)
  }
  spacingOptionDom.onclick = function (evt) {
    evt.stopPropagation()
  }
  const changeSpacingBefore = (value: number) => {
    const spacing = Math.max(0, Math.round(value) || 0)
    spacingBeforeInputDom.value = `${spacing}`
    instance.command.executeSpacingBefore(spacing)
  }
  const changeSpacingAfter = (value: number) => {
    const spacing = Math.max(0, Math.round(value) || 0)
    spacingAfterInputDom.value = `${spacing}`
    instance.command.executeSpacingAfter(spacing)
  }
  spacingOptionDom.querySelector<HTMLButtonElement>(
    '[data-spacingbefore-decrease]'
  )!.onclick = () =>
    changeSpacingBefore(Number(spacingBeforeInputDom.value) - 6)
  spacingOptionDom.querySelector<HTMLButtonElement>(
    '[data-spacingbefore-increase]'
  )!.onclick = () =>
    changeSpacingBefore(Number(spacingBeforeInputDom.value) + 6)
  spacingOptionDom.querySelector<HTMLButtonElement>(
    '[data-spacingafter-decrease]'
  )!.onclick = () => changeSpacingAfter(Number(spacingAfterInputDom.value) - 6)
  spacingOptionDom.querySelector<HTMLButtonElement>(
    '[data-spacingafter-increase]'
  )!.onclick = () => changeSpacingAfter(Number(spacingAfterInputDom.value) + 6)
  spacingBeforeInputDom.onchange = () =>
    changeSpacingBefore(Number(spacingBeforeInputDom.value))
  spacingAfterInputDom.onchange = () =>
    changeSpacingAfter(Number(spacingAfterInputDom.value))

  // 段落缩进（与段落间距同弹窗维护）
  const indentInputMap: Record<string, HTMLInputElement> = {}
  const indentConfig = [
    {
      key: 'indentleft',
      execute: (value: number) => instance.command.executeIndentLeft(value),
      clampMin: 0
    },
    {
      key: 'indentright',
      execute: (value: number) => instance.command.executeIndentRight(value),
      clampMin: 0
    },
    {
      key: 'indentfirstline',
      execute: (value: number) => instance.command.executeIndentFirstLine(value)
    }
  ]
  indentConfig.forEach(({ key, execute, clampMin }) => {
    const input = spacingOptionDom.querySelector<HTMLInputElement>(
      `[data-${key}-input]`
    )!
    indentInputMap[key] = input
    const change = (value: number) => {
      let indent = Math.round(value) || 0
      if (clampMin !== undefined) indent = Math.max(clampMin, indent)
      input.value = `${indent}`
      execute(indent)
    }
    spacingOptionDom.querySelector<HTMLButtonElement>(
      `[data-${key}-decrease]`
    )!.onclick = () => change(Number(input.value) - 16)
    spacingOptionDom.querySelector<HTMLButtonElement>(
      `[data-${key}-increase]`
    )!.onclick = () => change(Number(input.value) + 16)
    input.onchange = () => change(Number(input.value))
  })

  // 制表位（结构化行编辑：Position + 前导符；右上清除、底部添加）
  const tabStopRowsDom = spacingOptionDom.querySelector<HTMLDivElement>(
    '[data-tabstops-rows]'
  )!
  let latestTabStops: ITabStop[] = []
  const TABSTOP_TYPE_OPTIONS = [
    { value: TabStopType.LEFT, label: 'Left' },
    { value: TabStopType.CENTER, label: 'Center' },
    { value: TabStopType.RIGHT, label: 'Right' }
  ]
  const TABSTOP_LEADER_OPTIONS = [
    { value: '', label: 'None' },
    { value: 'dot', label: 'Dots' },
    { value: 'hyphen', label: 'Dashes' },
    { value: 'underline', label: 'Underline' }
  ]
  const TABSTOP_DELETE_ICON =
    '<svg viewBox="0 0 1024 1024" width="12" height="12"><path fill="currentColor" d="M820.1 68.3H649V42.5c0-23.6-19.1-42.7-42.7-42.7H417.7c-23.6 0-42.7 19.1-42.7 42.7v25.8H203.9c-23.6 0-42.7 19.1-42.7 42.7v68.3c0 23.6 19.1 42.7 42.7 42.7h616.2c23.6 0 42.7-19.1 42.7-42.7V111c0-23.6-19.1-42.7-42.7-42.7zM853.9 264.7H170.1c-28.3 0-51.2 22.9-51.2 51.2v34.1c0 28.3 22.9 51.2 51.2 51.2h17.1v563.2c0 32.5 26.3 59.7 59.7 59.7h529.1c32.5 0 59.7-26.3 59.7-59.7V401.1h17.1c28.3 0 51.2-22.9 51.2-51.2v-34.1c0-28.3-22.9-51.2-51.2-51.2z"/></svg>'
  function renderTabStopRows(stops: ITabStop[]) {
    tabStopRowsDom.innerHTML = ''
    stops.forEach(stop => {
      const row = document.createElement('div')
      row.className = 'tabstop-row'
      const positionInput = document.createElement('input')
      positionInput.type = 'number'
      positionInput.min = '1'
      positionInput.placeholder = 'Position'
      positionInput.className = 'tabstop-row__position'
      positionInput.value = `${stop.position}`
      const typeSelect = document.createElement('select')
      typeSelect.className = 'tabstop-row__type'
      TABSTOP_TYPE_OPTIONS.forEach(({ value, label }) => {
        const option = document.createElement('option')
        option.value = value
        option.text = label
        if ((stop.type || TabStopType.LEFT) === value) option.selected = true
        typeSelect.appendChild(option)
      })
      const leaderSelect = document.createElement('select')
      leaderSelect.className = 'tabstop-row__leader'
      TABSTOP_LEADER_OPTIONS.forEach(({ value, label }) => {
        const option = document.createElement('option')
        option.value = value
        option.text = label
        if ((stop.leader || '') === value) option.selected = true
        leaderSelect.appendChild(option)
      })
      const deleteButton = document.createElement('button')
      deleteButton.type = 'button'
      deleteButton.className = 'tabstop-row__delete'
      deleteButton.title = 'Delete'
      deleteButton.innerHTML = TABSTOP_DELETE_ICON
      row.append(positionInput, typeSelect, leaderSelect, deleteButton)
      tabStopRowsDom.appendChild(row)
    })
  }
  const collectTabStops = (): ITabStop[] => {
    const stops: ITabStop[] = []
    tabStopRowsDom.querySelectorAll('.tabstop-row').forEach(row => {
      const position = Number(
        row.querySelector<HTMLInputElement>('.tabstop-row__position')!.value
      )
      if (!(position > 0)) return
      const type = (<HTMLSelectElement>row.querySelector('.tabstop-row__type')!)
        .value as TabStopType
      const leader = (<HTMLSelectElement>(
        row.querySelector('.tabstop-row__leader')!
      )).value as TabStopLeader
      stops.push({
        position: Math.round(position),
        type,
        ...(leader ? { leader } : {})
      })
    })
    return stops.sort((a, b) => a.position - b.position)
  }
  const applyTabStops = () => {
    instance.command.executeSetTabStops(collectTabStops())
  }
  tabStopRowsDom.addEventListener('change', applyTabStops)
  tabStopRowsDom.addEventListener('click', evt => {
    const deleteButton = (evt.target as HTMLElement).closest(
      '.tabstop-row__delete'
    )
    if (!deleteButton) return
    deleteButton.closest('.tabstop-row')!.remove()
    applyTabStops()
  })
  spacingOptionDom
    .querySelector<HTMLButtonElement>('[data-tabstops-clear]')!
    .addEventListener('click', () => {
      renderTabStopRows([])
      instance.command.executeSetTabStops([])
    })
  spacingOptionDom
    .querySelector<HTMLButtonElement>('[data-tabstops-add]')!
    .addEventListener('click', () => {
      const stops = collectTabStops()
      const lastPosition = stops.length ? stops[stops.length - 1].position : 0
      renderTabStopRows([
        ...stops,
        { position: lastPosition + 64, type: TabStopType.LEFT }
      ])
    })

  const listDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__list')!
  listDom.title = `List (${isApple ? '⌘' : 'Ctrl'}+Shift+U)`
  const listOptionDom = listDom.querySelector<HTMLDivElement>('.options')!
  listDom.onclick = function () {
    console.log('list')
    listOptionDom.classList.toggle('visible')
  }
  listOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    const listType = <ListType>li.dataset.listType || null
    const listStyle = <ListStyle>(<unknown>li.dataset.listStyle)
    instance.command.executeList(listType, listStyle)
  }

  // 4. | 表格 | 图片 | Link | 分割线 | Watermark | Code block | 分隔符 | 控件 | 复选框 | LaTeX | 日期选择器
  const tableDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__table')!
  const tablePanelContainer = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__table__collapse'
  )!
  const tableClose = menuRoot.querySelector<HTMLDivElement>('.table-close')!
  const tableTitle = menuRoot.querySelector<HTMLDivElement>('.table-select')!
  const tablePanel = menuRoot.querySelector<HTMLDivElement>('.table-panel')!
  // 绘制行列
  const tableCellList: HTMLDivElement[][] = []
  tablePanel.replaceChildren()
  for (let i = 0; i < 10; i++) {
    const tr = document.createElement('div')
    tr.classList.add('table-row')
    const trCellList: HTMLDivElement[] = []
    for (let j = 0; j < 10; j++) {
      const td = document.createElement('div')
      td.classList.add('table-cel')
      tr.append(td)
      trCellList.push(td)
    }
    tablePanel.append(tr)
    tableCellList.push(trCellList)
  }
  let colIndex = 0
  let rowIndex = 0
  // 移除所有格选择
  function removeAllTableCellSelect() {
    tableCellList.forEach(tr => {
      tr.forEach(td => td.classList.remove('active'))
    })
  }
  // 设置标题Content
  function setTableTitle(payload: string) {
    tableTitle.innerText = payload
  }
  // 恢复初始状态
  function recoveryTable() {
    // 还原选择Style、标题、选择行列
    removeAllTableCellSelect()
    setTableTitle('Insert')
    colIndex = 0
    rowIndex = 0
    // 隐藏panel
    tablePanelContainer.style.display = 'none'
  }
  tableDom.onclick = function () {
    console.log('table')
    tablePanelContainer!.style.display = 'block'
  }
  tablePanel.onmousemove = function (evt) {
    const celSize = 16
    const rowMarginTop = 10
    const celMarginRight = 6
    const { offsetX, offsetY } = evt
    // 移除所有选择
    removeAllTableCellSelect()
    colIndex = Math.ceil(offsetX / (celSize + celMarginRight)) || 1
    rowIndex = Math.ceil(offsetY / (celSize + rowMarginTop)) || 1
    // 改变选择Style
    tableCellList.forEach((tr, trIndex) => {
      tr.forEach((td, tdIndex) => {
        if (tdIndex < colIndex && trIndex < rowIndex) {
          td.classList.add('active')
        }
      })
    })
    // 改变表格标题
    setTableTitle(`${rowIndex}×${colIndex}`)
  }
  tableClose.onclick = function () {
    recoveryTable()
  }
  tablePanel.onclick = function () {
    // 应用选择
    instance.command.executeInsertTable(rowIndex, colIndex)
    recoveryTable()
  }

  const imageDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__image')!
  const imageFileDom = menuRoot.querySelector<HTMLInputElement>('#image')!
  const imageSize = (src: string, crossOrigin: boolean) =>
    new Promise<{ width: number; height: number }>((resolve, reject) => {
      const image = new Image()
      if (crossOrigin) image.crossOrigin = 'anonymous'
      image.onload = () => resolve({ width: image.width, height: image.height })
      image.onerror = () => reject(new Error('The image could not be read.'))
      image.src = src
    })
  let imageRange: ReturnType<Editor['command']['getRange']> | null = null
  const openImagePicker = (mode: 'embed' | 'upload') => {
    const range = instance.command.getRange()
    if (range.startIndex >= 0 && range.endIndex >= 0) imageRange = { ...range }
    imageFileDom.dataset.mode = mode
    imageFileDom.click()
  }
  const placeImage = (value: string, width: number, height: number) => {
    const current = instance.command.getRange()
    if ((current.startIndex < 0 || current.endIndex < 0) && imageRange) {
      instance.command.executeReplaceRange(imageRange)
    }
    const placed = instance.command.executeImage({ value, width, height })
    if (placed) return
    instance.command.executeAppendElementList([
      { type: ElementType.IMAGE, value, width, height }
    ])
  }
  imageDom.onclick = () => openImagePicker('upload')
  const onPickImage = (event: Event) => {
    const mode = (event as CustomEvent<string>).detail
    openImagePicker(mode === 'upload' ? 'upload' : 'embed')
  }
  menuRoot.addEventListener('ce-pick-image', onPickImage)
  cleanups.push(() => menuRoot.removeEventListener('ce-pick-image', onPickImage))
  imageFileDom.onchange = async function () {
    const file = imageFileDom.files?.[0]
    const mode = imageFileDom.dataset.mode === 'upload' ? 'upload' : 'embed'
    imageFileDom.value = ''
    if (!file) return
    if (mode === 'upload' && hooks.onUploadImage) {
      try {
        const source = await hooks.onUploadImage(file)
        if (!source) {
          hooks.onError?.('Image upload failed')
          return
        }
        const size = await imageSize(source, true).catch(() => ({ width: 300, height: 200 }))
        placeImage(source, size.width, size.height)
        return
      } catch (err: any) {
        hooks.onError?.(err?.message || 'Image upload failed')
        return
      }
    }
    const value = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
    const size = await imageSize(value, false)
    placeImage(value, size.width, size.height)
  }

  const hyperlinkDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__hyperlink'
  )!
  hyperlinkDom.onclick = function () {
    console.log('hyperlink')
    new Dialog({
      title: 'Link',
      data: [
        {
          type: 'text',
          label: 'Text',
          name: 'name',
          required: true,
          placeholder: 'Text',
          value: instance.command.getRangeText()
        },
        {
          type: 'text',
          label: 'Link',
          name: 'url',
          required: true,
          placeholder: 'Link'
        }
      ],
      onConfirm: payload => {
        const name = payload.find(p => p.name === 'name')?.value
        if (!name) return
        const url = payload.find(p => p.name === 'url')?.value
        if (!url) return
        instance.command.executeHyperlink({
          url,
          valueList: splitText(name).map(n => ({
            value: n,
            size: 16
          }))
        })
      }
    })
  }

  const separatorDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__separator'
  )!
  const separatorOptionDom =
    separatorDom.querySelector<HTMLDivElement>('.options')!
  separatorDom.onclick = function () {
    console.log('separator')
    separatorOptionDom.classList.toggle('visible')
  }
  separatorOptionDom.onmousedown = function (evt) {
    let payload: number[] = []
    const li = evt.target as HTMLLIElement
    const separatorDash = li.dataset.separator?.split(',').map(Number)
    if (separatorDash) {
      const isSingleLine = separatorDash.every(d => d === 0)
      if (!isSingleLine) {
        payload = separatorDash
      }
    }
    instance.command.executeSeparator(payload)
  }

  const pageBreakDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__page-break'
  )!
  pageBreakDom.onclick = function () {
    console.log('pageBreak')
    instance.command.executePageBreak()
  }

  const watermarkDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__watermark'
  )!
  const watermarkOptionDom =
    watermarkDom.querySelector<HTMLDivElement>('.options')!
  watermarkDom.onclick = function () {
    console.log('watermark')
    watermarkOptionDom.classList.toggle('visible')
  }
  watermarkOptionDom.onmousedown = function (evt) {
    const li = evt.target as HTMLLIElement
    const menu = li.dataset.menu!
    watermarkOptionDom.classList.remove('visible')
    if (menu === 'add') {
      new Dialog({
        title: 'Watermark',
        data: [
          {
            type: 'text',
            label: 'Content',
            name: 'data',
            required: true,
            placeholder: 'Content'
          },
          {
            type: 'color',
            label: 'Color',
            name: 'color',
            required: true,
            value: '#AEB5C0'
          },
          {
            type: 'number',
            label: 'Font size',
            name: 'size',
            required: true,
            value: '120'
          },
          {
            type: 'number',
            label: 'Opacity',
            name: 'opacity',
            required: true,
            value: '0.3'
          },
          {
            type: 'select',
            label: 'Repeat',
            name: 'repeat',
            value: '0',
            required: false,
            options: [
              {
                label: 'Once',
                value: '0'
              },
              {
                label: 'Repeat',
                value: '1'
              }
            ]
          },
          {
            type: 'number',
            label: 'Horizontal gap',
            name: 'horizontalGap',
            required: false,
            value: '10'
          },
          {
            type: 'number',
            label: 'Vertical gap',
            name: 'verticalGap',
            required: false,
            value: '10'
          }
        ],
        onConfirm: payload => {
          const nullableIndex = payload.findIndex(p => !p.value)
          if (~nullableIndex) return
          const watermark = payload.reduce(
            (pre, cur) => {
              pre[cur.name] = cur.value
              return pre
            },
            <any>{}
          )
          const repeat = watermark.repeat === '1'
          instance.command.executeAddWatermark({
            data: watermark.data,
            color: watermark.color,
            size: Number(watermark.size),
            opacity: Number(watermark.opacity),
            repeat,
            gap:
              repeat && watermark.horizontalGap && watermark.verticalGap
                ? [
                    Number(watermark.horizontalGap),
                    Number(watermark.verticalGap)
                  ]
                : undefined
          })
        }
      })
    } else {
      instance.command.executeDeleteWatermark()
    }
  }

  const codeblockDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__codeblock'
  )!
  codeblockDom.onclick = function () {
    console.log('codeblock')
    new Dialog({
      title: 'Code block',
      data: [
        {
          type: 'textarea',
          name: 'codeblock',
          placeholder: 'Code',
          width: 500,
          height: 300
        }
      ],
      onConfirm: payload => {
        const codeblock = payload.find(p => p.name === 'codeblock')?.value
        if (!codeblock) return
        instance.command.executeInsertCodeblock(codeblock)
      }
    })
  }

  const controlDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__control'
  )!
  const controlOptionDom = controlDom.querySelector<HTMLDivElement>('.options')!
  controlDom.onclick = function () {
    console.log('control')
    controlOptionDom.classList.toggle('visible')
  }
  controlOptionDom.onmousedown = function (evt) {
    controlOptionDom.classList.remove('visible')
    const li = evt.target as HTMLLIElement
    const type = <ControlType>li.dataset.control
    switch (type) {
      case ControlType.TEXT:
        new Dialog({
          title: 'Text control',
          data: [
            {
              type: 'text',
              label: 'Placeholder',
              name: 'placeholder',
              required: true,
              placeholder: 'Placeholder'
            },
            {
              type: 'text',
              label: 'Default',
              name: 'value',
              placeholder: 'Default value'
            }
          ],
          onConfirm: payload => {
            const placeholder = payload.find(
              p => p.name === 'placeholder'
            )?.value
            if (!placeholder) return
            const value = payload.find(p => p.name === 'value')?.value || ''
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                value: value
                  ? [
                      {
                        value
                      }
                    ]
                  : null,
                placeholder
              }
            })
          }
        })
        break
      case ControlType.SELECT:
        new Dialog({
          title: 'Dropdown control',
          data: [
            {
              type: 'text',
              label: 'Placeholder',
              name: 'placeholder',
              required: true,
              placeholder: 'Placeholder'
            },
            {
              type: 'text',
              label: 'Default',
              name: 'code',
              placeholder: 'Default value'
            },
            {
              type: 'textarea',
              label: 'Values',
              name: 'valueSets',
              required: true,
              height: 100,
              placeholder: `Enter a JSON value list, for example:\n[{\n"value":"Yes",\n"code":"yes"\n}]`
            }
          ],
          onConfirm: payload => {
            const placeholder = payload.find(
              p => p.name === 'placeholder'
            )?.value
            if (!placeholder) return
            const valueSets = payload.find(p => p.name === 'valueSets')?.value
            if (!valueSets) return
            const code = payload.find(p => p.name === 'code')?.value
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                code,
                value: null,
                placeholder,
                valueSets: JSON.parse(valueSets)
              }
            })
          }
        })
        break
      case ControlType.CHECKBOX:
        new Dialog({
          title: 'Checkbox control',
          data: [
            {
              type: 'text',
              label: 'Default',
              name: 'code',
              placeholder: 'Default values, separated by commas'
            },
            {
              type: 'textarea',
              label: 'Values',
              name: 'valueSets',
              required: true,
              height: 100,
              placeholder: `Enter a JSON value list, for example:\n[{\n"value":"Yes",\n"code":"yes"\n}]`
            },
            {
              type: 'select',
              label: 'Style',
              name: 'markType',
              value: CheckboxMarkType.CHECK,
              required: true,
              options: [
                {
                  label: 'Check',
                  value: CheckboxMarkType.CHECK
                },
                {
                  label: 'Cross',
                  value: CheckboxMarkType.CROSS
                }
              ]
            }
          ],
          onConfirm: payload => {
            const valueSets = payload.find(p => p.name === 'valueSets')?.value
            if (!valueSets) return
            const code = payload.find(p => p.name === 'code')?.value
            const markType = <CheckboxMarkType>(
              payload.find(p => p.name === 'markType')?.value
            )
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                code,
                value: null,
                valueSets: JSON.parse(valueSets),
                markType
              }
            })
          }
        })
        break
      case ControlType.RADIO:
        new Dialog({
          title: 'Radio control',
          data: [
            {
              type: 'text',
              label: 'Default',
              name: 'code',
              placeholder: 'Default value'
            },
            {
              type: 'textarea',
              label: 'Values',
              name: 'valueSets',
              required: true,
              height: 100,
              placeholder: `Enter a JSON value list, for example:\n[{\n"value":"Yes",\n"code":"yes"\n}]`
            }
          ],
          onConfirm: payload => {
            const valueSets = payload.find(p => p.name === 'valueSets')?.value
            if (!valueSets) return
            const code = payload.find(p => p.name === 'code')?.value
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                code,
                value: null,
                valueSets: JSON.parse(valueSets)
              }
            })
          }
        })
        break
      case ControlType.DATE:
        new Dialog({
          title: 'Date control',
          data: [
            {
              type: 'text',
              label: 'Placeholder',
              name: 'placeholder',
              required: true,
              placeholder: 'Placeholder'
            },
            {
              type: 'text',
              label: 'Default',
              name: 'value',
              placeholder: 'Default value'
            },
            {
              type: 'select',
              label: 'Date format',
              name: 'dateFormat',
              value: 'yyyy-MM-dd HH:mm:ss',
              required: true,
              options: [
                {
                  label: 'yyyy-MM-dd HH:mm:ss',
                  value: 'yyyy-MM-dd HH:mm:ss'
                },
                {
                  label: 'yyyy-MM-dd',
                  value: 'yyyy-MM-dd'
                },
                {
                  label: 'dd MMM yyyy HH:mm:ss',
                  value: 'dd MMM yyyy HH:mm:ss'
                }
              ]
            }
          ],
          onConfirm: payload => {
            const placeholder = payload.find(
              p => p.name === 'placeholder'
            )?.value
            if (!placeholder) return
            const value = payload.find(p => p.name === 'value')?.value || ''
            const dateFormat =
              payload.find(p => p.name === 'dateFormat')?.value || ''
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                dateFormat,
                value: value
                  ? [
                      {
                        value
                      }
                    ]
                  : null,
                placeholder
              }
            })
          }
        })
        break
      case ControlType.NUMBER:
        new Dialog({
          title: 'Number control',
          data: [
            {
              type: 'text',
              label: 'Placeholder',
              name: 'placeholder',
              required: true,
              placeholder: 'Placeholder'
            },
            {
              type: 'text',
              label: 'Default',
              name: 'value',
              placeholder: 'Default value'
            }
          ],
          onConfirm: payload => {
            const placeholder = payload.find(
              p => p.name === 'placeholder'
            )?.value
            if (!placeholder) return
            const value = payload.find(p => p.name === 'value')?.value || ''
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                value: value
                  ? [
                      {
                        value
                      }
                    ]
                  : null,
                placeholder
              }
            })
          }
        })
        break
      default:
        break
    }
  }

  const checkboxDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__checkbox'
  )!
  checkboxDom.onclick = function () {
    console.log('checkbox')
    instance.command.executeInsertElementList([
      {
        type: ElementType.CHECKBOX,
        checkbox: {
          value: false
        },
        value: ''
      }
    ])
  }

  const radioDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__radio')!
  radioDom.onclick = function () {
    console.log('radio')
    instance.command.executeInsertElementList([
      {
        type: ElementType.RADIO,
        checkbox: {
          value: false
        },
        value: ''
      }
    ])
  }

  const latexDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__latex')!
  latexDom.onclick = function () {
    console.log('LaTeX')
    new Dialog({
      title: 'LaTeX',
      data: [
        {
          type: 'textarea',
          height: 100,
          name: 'value',
          placeholder: 'LaTeX'
        }
      ],
      onConfirm: payload => {
        const value = payload.find(p => p.name === 'value')?.value
        if (!value) return
        void instance.command.executeInsertFormula(value)
      }
    })
  }

  const dateDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__date')!
  const dateDomOptionDom = dateDom.querySelector<HTMLDivElement>('.options')!
  dateDom.onclick = function () {
    console.log('date')
    dateDomOptionDom.classList.toggle('visible')
    // 定位调整
    const bodyRect = document.body.getBoundingClientRect()
    const dateDomOptionRect = dateDomOptionDom.getBoundingClientRect()
    if (dateDomOptionRect.left + dateDomOptionRect.width > bodyRect.width) {
      dateDomOptionDom.style.right = '0px'
      dateDomOptionDom.style.left = 'unset'
    } else {
      dateDomOptionDom.style.right = 'unset'
      dateDomOptionDom.style.left = '0px'
    }
    // 当前日期
    const date = new Date()
    const year = date.getFullYear().toString()
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    const hour = date.getHours().toString().padStart(2, '0')
    const minute = date.getMinutes().toString().padStart(2, '0')
    const second = date.getSeconds().toString().padStart(2, '0')
    const dateString = `${year}-${month}-${day}`
    const dateTimeString = `${dateString} ${hour}:${minute}:${second}`
    dateDomOptionDom.querySelector<HTMLLIElement>('li:first-child')!.innerText =
      dateString
    dateDomOptionDom.querySelector<HTMLLIElement>('li:last-child')!.innerText =
      dateTimeString
  }
  dateDomOptionDom.onmousedown = function (evt) {
    const li = evt.target as HTMLLIElement
    const dateFormat = li.dataset.format!
    dateDomOptionDom.classList.remove('visible')
    instance.command.executeInsertElementList([
      {
        type: ElementType.DATE,
        value: '',
        dateFormat,
        valueList: [
          {
            value: li.innerText.trim()
          }
        ]
      }
    ])
  }

  const blockDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__block')!
  blockDom.onclick = function () {
    console.log('block')
    new Dialog({
      title: 'Content block',
      data: [
        {
          type: 'select',
          label: 'Type',
          name: 'type',
          value: 'iframe',
          required: true,
          options: [
            {
              label: 'Web page',
              value: 'iframe'
            },
            {
              label: 'Video',
              value: 'video'
            }
          ]
        },
        {
          type: 'number',
          label: 'Width',
          name: 'width',
          placeholder: 'Width (defaults to the text width)'
        },
        {
          type: 'number',
          label: 'Height',
          name: 'height',
          required: true,
          placeholder: 'Height'
        },
        {
          type: 'input',
          label: 'Address',
          name: 'src',
          required: false,
          placeholder: 'Address'
        },
        {
          type: 'textarea',
          label: 'HTML',
          height: 100,
          name: 'srcdoc',
          required: false,
          placeholder: 'HTML (used only for the web address type)'
        }
      ],
      onConfirm: payload => {
        const type = payload.find(p => p.name === 'type')?.value
        if (!type) return
        const width = payload.find(p => p.name === 'width')?.value
        const height = payload.find(p => p.name === 'height')?.value
        if (!height) return
        // Address或HTML代码至少存在一项
        const src = payload.find(p => p.name === 'src')?.value
        const srcdoc = payload.find(p => p.name === 'srcdoc')?.value
        const block: IBlock = {
          type: <BlockType>type
        }
        if (block.type === BlockType.IFRAME) {
          if (!src && !srcdoc) return
          block.iframeBlock = {
            src,
            srcdoc
          }
        } else if (block.type === BlockType.VIDEO) {
          if (!src) return
          block.videoBlock = {
            src
          }
        }
        const blockElement: IElement = {
          type: ElementType.BLOCK,
          value: '',
          height: Number(height),
          block
        }
        if (width) {
          blockElement.width = Number(width)
        }
        instance.command.executeInsertElementList([blockElement])
      }
    })
  }

  // 5. | 搜索&替换 | 打印 |
  const searchCollapseDom = menuRoot.querySelector<HTMLDivElement>(
    '.menu-item__search__collapse'
  )!
  const searchInputDom = menuRoot.querySelector<HTMLInputElement>(
    '.menu-item__search__collapse__search input'
  )!
  const replaceInputDom = menuRoot.querySelector<HTMLInputElement>(
    '.menu-item__search__collapse__replace input'
  )!
  const searchRegInputDom =
    menuRoot.querySelector<HTMLInputElement>('#option-reg')!
  const searchCaseInputDom =
    menuRoot.querySelector<HTMLInputElement>('#option-case')!
  const searchSelectionInputDom =
    menuRoot.querySelector<HTMLInputElement>('#option-selection')!
  const searchDom =
    menuRoot.querySelector<HTMLDivElement>('.menu-item__search')!
  searchDom.title = `Find and replace (${isApple ? '⌘' : 'Ctrl'}+F)`
  const searchResultDom =
    searchCollapseDom.querySelector<HTMLLabelElement>('.search-result')!
  function setSearchResult() {
    const result = instance.command.getSearchNavigateInfo()
    if (result) {
      const { index, count } = result
      searchResultDom.innerText = `${index}/${count}`
    } else {
      searchResultDom.innerText = ''
    }
  }
  searchDom.onclick = function () {
    instance.command.executeFindReplace({ locale: 'en' })
  }
  searchCollapseDom.querySelector<HTMLSpanElement>('span')!.onclick =
    function () {
      searchCollapseDom.style.display = 'none'
      searchInputDom.value = ''
      replaceInputDom.value = ''
      instance.command.executeSearch(null)
      setSearchResult()
    }

  function emitSearch() {
    instance.command.executeSearch(searchInputDom.value || null, {
      isRegEnable: searchRegInputDom.checked,
      isIgnoreCase: searchCaseInputDom.checked,
      isLimitSelection: searchSelectionInputDom.checked
    })
    setSearchResult()
  }

  searchInputDom.oninput = emitSearch
  searchRegInputDom.onchange = emitSearch
  searchCaseInputDom.onchange = emitSearch
  searchSelectionInputDom.onchange = emitSearch
  searchInputDom.onkeydown = function (evt) {
    if (evt.key === 'Enter') {
      emitSearch()
    }
  }
  searchCollapseDom.querySelector<HTMLButtonElement>('button')!.onclick =
    function () {
      const searchValue = searchInputDom.value
      const replaceValue = replaceInputDom.value
      if (searchValue && searchValue !== replaceValue) {
        instance.command.executeReplace(replaceValue)
      }
    }
  searchCollapseDom.querySelector<HTMLDivElement>('.arrow-left')!.onclick =
    function () {
      instance.command.executeSearchNavigatePre()
      setSearchResult()
    }
  searchCollapseDom.querySelector<HTMLDivElement>('.arrow-right')!.onclick =
    function () {
      instance.command.executeSearchNavigateNext()
      setSearchResult()
    }

  const printDom = menuRoot.querySelector<HTMLDivElement>('.menu-item__print')!
  printDom.title = `Print (${isApple ? '⌘' : 'Ctrl'}+P)`
  printDom.onclick = function () {
    console.log('print')
    instance.command.executePrint()
  }

  // 6. 目录显隐 | 页面模式 | 纸张缩放 | 纸张大小 | 纸张方向 | Margins | 全屏 | 设置
  const editorOptionDom =
    menuRoot.querySelector<HTMLDivElement>('.editor-option')!
  editorOptionDom.onclick = function () {
    const options = instance.command.getOptions()
    new Dialog({
      title: 'Editor options',
      data: [
        {
          type: 'textarea',
          name: 'option',
          width: 350,
          height: 300,
          required: true,
          value: JSON.stringify(options, null, 2),
          placeholder: 'Editor options as JSON'
        }
      ],
      onConfirm: payload => {
        const newOptionValue = payload.find(p => p.name === 'option')?.value
        if (!newOptionValue) return
        const newOption = JSON.parse(newOptionValue)
        instance.command.executeUpdateOptions(newOption)
      }
    })
  }

  async function updateCatalog() {
    if (hooks.externalCatalog) return
    const catalog = await instance.command.getCatalog()
    const catalogMainDom =
      menuRoot.querySelector<HTMLDivElement>('.catalog__main')!
    catalogMainDom.innerHTML = ''
    if (catalog) {
      const appendCatalog = (
        parent: HTMLDivElement,
        catalogItems: ICatalogItem[]
      ) => {
        for (let c = 0; c < catalogItems.length; c++) {
          const catalogItem = catalogItems[c]
          const catalogItemDom = document.createElement('div')
          catalogItemDom.classList.add('catalog-item')
          // 渲染
          const catalogItemContentDom = document.createElement('div')
          catalogItemContentDom.classList.add('catalog-item__content')
          const catalogItemContentSpanDom = document.createElement('span')
          catalogItemContentSpanDom.innerText = catalogItem.name
          catalogItemContentDom.append(catalogItemContentSpanDom)
          // 定位
          catalogItemContentDom.onclick = () => {
            instance.command.executeLocationCatalog(catalogItem.id)
          }
          catalogItemDom.append(catalogItemContentDom)
          if (catalogItem.subCatalog && catalogItem.subCatalog.length) {
            appendCatalog(catalogItemDom, catalogItem.subCatalog)
          }
          // 追加
          parent.append(catalogItemDom)
        }
      }
      appendCatalog(catalogMainDom, catalog)
    }
  }
  let isCatalogShow = false
  const catalogDom = menuRoot.querySelector<HTMLElement>('.catalog')!
  const catalogModeDom =
    menuRoot.querySelector<HTMLDivElement>('.catalog-mode')!
  const catalogHeaderCloseDom = menuRoot.querySelector<HTMLDivElement>(
    '.catalog__header__close'
  )!
  const switchCatalog = () => {
    isCatalogShow = !isCatalogShow
    if (isCatalogShow) {
      catalogDom.style.display = 'block'
      updateCatalog()
    } else {
      catalogDom.style.display = 'none'
    }
  }
  catalogModeDom.onclick = switchCatalog
  catalogHeaderCloseDom.onclick = switchCatalog

  const pageModeDom = menuRoot.querySelector<HTMLDivElement>('.page-mode')!
  const pageModeOptionsDom =
    pageModeDom.querySelector<HTMLDivElement>('.options')!
  pageModeDom.onclick = function () {
    pageModeOptionsDom.classList.toggle('visible')
  }
  pageModeOptionsDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    instance.command.executePageMode(<PageMode>li.dataset.pageMode!)
  }

  menuRoot.querySelector<HTMLDivElement>('.page-scale-percentage')!.onclick =
    function () {
      console.log('page-scale-recovery')
      instance.command.executePageScaleRecovery()
    }

  menuRoot.querySelector<HTMLDivElement>('.page-scale-minus')!.onclick =
    function () {
      console.log('page-scale-minus')
      instance.command.executePageScaleMinus()
    }

  menuRoot.querySelector<HTMLDivElement>('.page-scale-add')!.onclick =
    function () {
      console.log('page-scale-add')
      instance.command.executePageScaleAdd()
    }

  // 纸张大小
  const paperSizeDom = menuRoot.querySelector<HTMLDivElement>('.paper-size')!
  const paperSizeDomOptionsDom =
    paperSizeDom.querySelector<HTMLDivElement>('.options')!
  paperSizeDom.onclick = function () {
    paperSizeDomOptionsDom.classList.toggle('visible')
  }
  paperSizeDomOptionsDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    const paperType = li.dataset.paperSize!
    const [width, height] = paperType.split('*').map(Number)
    instance.command.executePaperSize(width, height)
    // 纸张状态回显
    paperSizeDomOptionsDom
      .querySelectorAll('li')
      .forEach(child => child.classList.remove('active'))
    li.classList.add('active')
  }

  // 纸张方向
  const paperDirectionDom =
    menuRoot.querySelector<HTMLDivElement>('.paper-direction')!
  const paperDirectionDomOptionsDom =
    paperDirectionDom.querySelector<HTMLDivElement>('.options')!
  paperDirectionDom.onclick = function () {
    paperDirectionDomOptionsDom.classList.toggle('visible')
  }
  paperDirectionDomOptionsDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    if (li.tagName !== 'LI' || li.classList.contains('option-caption')) return
    const { paperDirection, sectionDirection } = li.dataset
    if (sectionDirection) {
      // 指定页面方向（本节）
      instance.command.executePageDirection(
        sectionDirection === 'inherit' ? null : <PaperDirection>sectionDirection
      )
    } else if (paperDirection) {
      instance.command.executePaperDirection(<PaperDirection>paperDirection)
    }
    // 纸张方向状态回显
    paperDirectionDomOptionsDom
      .querySelectorAll('li')
      .forEach(child => child.classList.remove('active'))
    li.classList.add('active')
  }

  // 页面边距
  const paperMarginDom =
    menuRoot.querySelector<HTMLDivElement>('.paper-margin')!
  paperMarginDom.onclick = function () {
    const [topMargin, rightMargin, bottomMargin, leftMargin] =
      instance.command.getPaperMargin()
    new Dialog({
      title: 'Margins',
      data: [
        {
          type: 'text',
          label: 'Top',
          name: 'top',
          required: true,
          value: `${topMargin}`,
          placeholder: 'Top margin'
        },
        {
          type: 'text',
          label: 'Bottom',
          name: 'bottom',
          required: true,
          value: `${bottomMargin}`,
          placeholder: 'Bottom margin'
        },
        {
          type: 'text',
          label: 'Left',
          name: 'left',
          required: true,
          value: `${leftMargin}`,
          placeholder: 'Left margin'
        },
        {
          type: 'text',
          label: 'Right',
          name: 'right',
          required: true,
          value: `${rightMargin}`,
          placeholder: 'Right margin'
        }
      ],
      onConfirm: payload => {
        const top = payload.find(p => p.name === 'top')?.value
        if (!top) return
        const bottom = payload.find(p => p.name === 'bottom')?.value
        if (!bottom) return
        const left = payload.find(p => p.name === 'left')?.value
        if (!left) return
        const right = payload.find(p => p.name === 'right')?.value
        if (!right) return
        instance.command.executeSetPaperMargin([
          Number(top),
          Number(right),
          Number(bottom),
          Number(left)
        ])
      }
    })
  }

  // Columns配置
  const columnConfigDom =
    menuRoot.querySelector<HTMLDivElement>('.column-config')!
  columnConfigDom.onclick = function () {
    const current = instance.command.getColumns()
    const count = current?.count ?? 1
    const gap = current?.gap ?? 20
    const separator = current?.separator ? 'true' : 'false'
    new Dialog({
      title: 'Columns',
      data: [
        {
          type: 'select',
          label: 'Columns',
          name: 'count',
          required: true,
          value: `${count}`,
          options: [
            { value: '1', label: '1 (off)' },
            { value: '2', label: '2' },
            { value: '3', label: '3' },
            { value: '4', label: '4' },
            { value: '5', label: '5' }
          ]
        },
        {
          type: 'text',
          label: 'Gap',
          name: 'gap',
          required: true,
          value: `${gap}`,
          placeholder: 'Column gap in pixels'
        },
        {
          type: 'select',
          label: 'Separator',
          name: 'separator',
          required: true,
          value: separator,
          options: [
            { value: 'false', label: 'Hide' },
            { value: 'true', label: 'Show' }
          ]
        }
      ],
      onConfirm: payload => {
        const countValue = payload.find(p => p.name === 'count')?.value
        if (!countValue) return
        const gapValue = payload.find(p => p.name === 'gap')?.value
        if (!gapValue) return
        const separatorValue = payload.find(p => p.name === 'separator')?.value
        if (!separatorValue) return
        instance.command.executeSetColumns({
          count: Number(countValue),
          gap: Number(gapValue),
          separator: separatorValue === 'true'
        })
      }
    })
  }

  // 标尺开关
  const rulerToggleDom =
    menuRoot.querySelector<HTMLDivElement>('.ruler-toggle')!
  rulerToggleDom.onclick = function () {
    instance.command.executeToggleRuler()
  }

  // 渲染后端切换
  const backendSwitchDom =
    menuRoot.querySelector<HTMLDivElement>('.backend-switch')!
  const backendOptionDom = backendSwitchDom.querySelector('.options')!
  const backendOptionList =
    backendSwitchDom.querySelectorAll<HTMLLIElement>('[data-backend]')
  const updateBackendOption = () => {
    const backend = instance.command.getOptions().backend
    backendSwitchDom.title = `Renderer: ${backend === BackendType.SVG ? 'SVG' : 'Canvas'}`
    backendOptionList.forEach(option => {
      option.classList.toggle('active', option.dataset.backend === backend)
    })
  }
  updateBackendOption()
  backendSwitchDom.querySelector('i')!.onclick = () => {
    backendOptionDom.classList.toggle('visible')
  }
  backendOptionList.forEach(option => {
    option.onclick = () => {
      instance.command.executeSetBackend(option.dataset.backend as BackendType)
      updateBackendOption()
      backendOptionDom.classList.remove('visible')
    }
  })

  // 全屏
  const fullscreenDom = menuRoot.querySelector<HTMLDivElement>('.fullscreen')!
  fullscreenDom.onclick = toggleFullscreen
  listen(window, 'keydown', evt => {
    if ((evt as KeyboardEvent).key === 'F11') {
      toggleFullscreen()
      evt.preventDefault()
    }
  })
  listen(document, 'fullscreenchange', () => {
    fullscreenDom.classList.toggle('exist')
  })
  function toggleFullscreen() {
    console.log('fullscreen')
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen()
    } else {
      document.exitFullscreen()
    }
  }

  // 7. 编辑器使用模式
  const modeList = [
    {
      mode: EditorMode.EDIT,
      name: 'Editing'
    },
    {
      mode: EditorMode.CLEAN,
      name: 'Clean view'
    },
    {
      mode: EditorMode.READONLY,
      name: 'Read-only'
    },
    {
      mode: EditorMode.FORM,
      name: 'Form'
    },
    {
      mode: EditorMode.PRINT,
      name: 'Print preview'
    },
    {
      mode: EditorMode.DESIGN,
      name: 'Design'
    },
    {
      mode: EditorMode.GRAFFITI,
      name: 'Draw'
    },
    {
      mode: EditorMode.TRACE,
      name: 'Track changes'
    }
  ]
  const modeElement = menuRoot.querySelector<HTMLDivElement>('.editor-mode')!
  const modeOptionsElement =
    modeElement.querySelector<HTMLUListElement>('.options')!
  const modeTextElement = modeElement.querySelector<HTMLSpanElement>('.text')!
  const modeTextMap = modeList.reduce<Record<string, string>>((acc, item) => {
    acc[item.mode] = item.name
    return acc
  }, {})
  // 初始 active 与 .text 对齐当前模式
  const currentMode = instance.command.getOptions().mode
  modeTextElement.innerText =
    modeTextMap[currentMode] || modeTextMap[EditorMode.EDIT]
  modeOptionsElement.querySelectorAll<HTMLLIElement>('li').forEach(li => {
    li.classList.toggle('active', li.dataset.mode === currentMode)
  })

  // 留痕记录开关（仅 "Track changes" 行可见；留痕查看模式下禁用）
  const traceToggleDom = menuRoot.querySelector<HTMLInputElement>(
    '.trace-toggle__input'
  )!
  traceToggleDom.checked = !instance.command.getOptions().trace?.disabled
  traceToggleDom.disabled = currentMode === EditorMode.TRACE
  traceToggleDom.onchange = function () {
    instance.command.executeToggleTrace(traceToggleDom.checked)
  }

  const applyMode = (mode: EditorMode) => {
    modeTextElement.innerText = modeTextMap[mode]
    instance.command.executeMode(mode)
    // 更新 active 高亮
    modeOptionsElement.querySelectorAll<HTMLLIElement>('li').forEach(li => {
      li.classList.toggle('active', li.dataset.mode === mode)
    })
    // 设置菜单栏权限视觉反馈
    const isReadonly = mode === EditorMode.READONLY || mode === EditorMode.TRACE
    const enableMenuList = ['search', 'print']
    menuRoot.querySelectorAll<HTMLDivElement>('.menu-item>div').forEach(dom => {
      const menu = dom.dataset.menu
      isReadonly && (!menu || !enableMenuList.includes(menu))
        ? dom.classList.add('disable')
        : dom.classList.remove('disable')
    })
    // 留痕查看模式禁止切回记录态
    traceToggleDom.disabled = mode === EditorMode.TRACE
  }
  modeElement.onclick = function (evt) {
    // 点击 li 时Once toggle 弹窗（交由 options 处理）
    if ((evt.target as HTMLElement).tagName === 'LI') return
    modeOptionsElement.classList.toggle('visible')
  }
  modeOptionsElement.onclick = function (evt) {
    const target = evt.target as HTMLElement
    if (target.closest('.trace-toggle')) return
    const li = target.closest('li')
    if (!li) return
    const mode = li.dataset.mode as EditorMode
    if (!modeTextMap[mode]) return
    applyMode(mode)
    modeOptionsElement.classList.remove('visible')
  }

  const spellcheckDom = menuRoot.querySelector<HTMLDivElement>('.spellcheck')!
  const spellcheckOptionsDom =
    spellcheckDom.querySelector<HTMLDivElement>('.options')!
  const spellcheckToggleDom = spellcheckDom.querySelector<HTMLInputElement>(
    '.spellcheck-toggle__input'
  )!
  spellcheckToggleDom.checked = !(
    instance.command.getOptions().spellcheck?.disabled ?? true
  )
  spellcheckDom.onclick = function (evt) {
    const target = evt.target as HTMLElement
    if (target.closest('.spellcheck-toggle')) return
    spellcheckOptionsDom.classList.toggle('visible')
  }
  let spellcheckPluginPromise: Promise<void> | null = null
  const loadSpellcheckPlugin = () => {
    if (!spellcheckPluginPromise) {
      spellcheckPluginPromise = Promise.reject(
        new Error('Spellcheck plugin is not bundled in this playground.')
      )
    }
    return spellcheckPluginPromise
  }
  spellcheckToggleDom.onchange = async function () {
    if (spellcheckToggleDom.checked) {
      try {
        await loadSpellcheckPlugin()
      } catch {
        spellcheckToggleDom.checked = false
      }
    }
    const currentOptions = instance.command.getOptions()
    instance.command.executeUpdateOptions({
      ...currentOptions,
      spellcheck: {
        ...currentOptions.spellcheck,
        disabled: !spellcheckToggleDom.checked
      }
    })
    spellcheckOptionsDom.classList.remove('visible')
  }

  // 模拟Comment
  const commentDom = menuRoot.querySelector<HTMLDivElement>('.comment')!
  async function updateComment() {
    const groupIds = await instance.command.getGroupIds()
    for (const comment of commentList) {
      const activeCommentDom = commentDom.querySelector<HTMLDivElement>(
        `.comment-item[data-id='${comment.id}']`
      )
      // 编辑器是否存在对应成组id
      if (groupIds.includes(comment.id)) {
        // 当前dom是否存在-不存在则追加
        if (!activeCommentDom) {
          const commentItem = document.createElement('div')
          commentItem.classList.add('comment-item')
          commentItem.setAttribute('data-id', comment.id)
          commentItem.onclick = () => {
            instance.command.executeLocationGroup(comment.id)
          }
          commentDom.append(commentItem)
          // 选区信息
          const commentItemTitle = document.createElement('div')
          commentItemTitle.classList.add('comment-item__title')
          commentItemTitle.append(document.createElement('span'))
          const commentItemTitleContent = document.createElement('span')
          commentItemTitleContent.innerText = comment.rangeText
          commentItemTitle.append(commentItemTitleContent)
          const closeDom = document.createElement('i')
          closeDom.onclick = () => {
            instance.command.executeDeleteGroup(comment.id)
          }
          commentItemTitle.append(closeDom)
          commentItem.append(commentItemTitle)
          // 基础信息
          const commentItemInfo = document.createElement('div')
          commentItemInfo.classList.add('comment-item__info')
          const commentItemInfoName = document.createElement('span')
          commentItemInfoName.innerText = comment.userName
          const commentItemInfoDate = document.createElement('span')
          commentItemInfoDate.innerText = comment.createdDate
          commentItemInfo.append(commentItemInfoName)
          commentItemInfo.append(commentItemInfoDate)
          commentItem.append(commentItemInfo)
          // 详细评论
          const commentItemContent = document.createElement('div')
          commentItemContent.classList.add('comment-item__content')
          commentItemContent.innerText = comment.content
          commentItem.append(commentItemContent)
          commentDom.append(commentItem)
        }
      } else {
        // 编辑器内不存在对应成组id则dom则移除
        activeCommentDom?.remove()
      }
    }
    // 按Comment文字在文档中的Position排序Comment卡片，避免连接线交Cross
    const orderedCommentItemList = commentList
      .map(comment => {
        const commentItemDom = commentDom.querySelector<HTMLDivElement>(
          `.comment-item[data-id='${comment.id}']`
        )
        const rectList = instance.command.getGroupRectList(comment.id)
        return commentItemDom && rectList?.length
          ? { commentItemDom, anchor: rectList[0] }
          : null
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.anchor.y - b.anchor.y || a.anchor.x - b.anchor.x)
    orderedCommentItemList.forEach(item =>
      commentDom.append(item.commentItemDom)
    )
    drawCommentLines()
  }
  // Comment连接线（在编辑器外绘制：通过 getGroupRectList 获取成组坐标）
  const commentLineSvg = document.createElementNS(
    'http://www.w3.org/2000/svg',
    'svg'
  )
  commentLineSvg.classList.add('comment-line')
  menuRoot.append(commentLineSvg)
  // 连接线开关（默认关闭）
  let isCommentLineVisible = false
  const commentLineSwitch = menuRoot.querySelector<HTMLInputElement>(
    '#comment-line-switch'
  )!
  commentLineSwitch.onchange = () => {
    isCommentLineVisible = commentLineSwitch.checked
    drawCommentLines()
  }
  function drawCommentLines() {
    // 清空已有连线
    while (commentLineSvg.firstChild) {
      commentLineSvg.firstChild.remove()
    }
    if (!isCommentLineVisible) return
    const pageContainer =
      menuRoot.querySelector<HTMLDivElement>('.ce-page-container')
    if (!pageContainer) return
    const pageRect = pageContainer.getBoundingClientRect()
    for (const comment of commentList) {
      const commentItemDom = commentDom.querySelector<HTMLDivElement>(
        `.comment-item[data-id='${comment.id}']`
      )
      if (!commentItemDom) continue
      // 成组元素矩形信息（相对编辑器书写区，已包含缩放）
      const rectList = instance.command.getGroupRectList(comment.id)
      if (!rectList?.length) continue
      const firstRect = rectList[0]
      // 起点：Comment文字首行右端中点；终点：Comment卡片左端中点
      const startX = pageRect.left + firstRect.x + firstRect.width
      const startY = pageRect.top + firstRect.y + firstRect.height / 2
      const itemRect = commentItemDom.getBoundingClientRect()
      const endX = itemRect.left
      const endY = itemRect.top + itemRect.height / 2
      const controlOffset = Math.max((endX - startX) / 2, 0)
      const path = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path'
      )
      path.setAttribute(
        'd',
        `M ${startX} ${startY} C ${startX + controlOffset} ${startY}, ${
          endX - controlOffset
        } ${endY}, ${endX} ${endY}`
      )
      if (commentItemDom.classList.contains('active')) {
        path.classList.add('active')
      }
      commentLineSvg.append(path)
    }
  }
  // 滚动/缩放时实时重绘（requestAnimationFrame 节流）
  let commentLineRafId = 0
  function requestDrawCommentLines() {
    cancelAnimationFrame(commentLineRafId)
    commentLineRafId = requestAnimationFrame(drawCommentLines)
  }
  listen(window, 'scroll', requestDrawCommentLines, true)
  listen(window, 'resize', requestDrawCommentLines)
  // 8. 内部事件监听
  instance.listener.rangeStyleChange = function (payload) {
    // 控件Type
    payload.type === ElementType.SUBSCRIPT
      ? subscriptDom.classList.add('active')
      : subscriptDom.classList.remove('active')
    payload.type === ElementType.SUPERSCRIPT
      ? superscriptDom.classList.add('active')
      : superscriptDom.classList.remove('active')
    payload.type === ElementType.SEPARATOR
      ? separatorDom.classList.add('active')
      : separatorDom.classList.remove('active')
    separatorOptionDom
      .querySelectorAll('li')
      .forEach(li => li.classList.remove('active'))
    if (payload.type === ElementType.SEPARATOR) {
      const separator = payload.dashArray.join(',') || '0,0'
      const curSeparatorDom = separatorOptionDom.querySelector<HTMLLIElement>(
        `[data-separator='${separator}']`
      )!
      if (curSeparatorDom) {
        curSeparatorDom.classList.add('active')
      }
    }

    // 富Text
    fontOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    const curFontDom = fontOptionDom.querySelector<HTMLLIElement>(
      `[data-family='${payload.font}']`
    )
    if (curFontDom) {
      fontSelectDom.innerText = curFontDom.innerText
      fontSelectDom.style.fontFamily = payload.font
      curFontDom.classList.add('active')
    }
    sizeOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    const curSizeDom = sizeOptionDom.querySelector<HTMLLIElement>(
      `[data-size='${payload.size}']`
    )
    if (curSizeDom) {
      sizeSelectDom.innerText = curSizeDom.innerText
      curSizeDom.classList.add('active')
    } else {
      sizeSelectDom.innerText = `${Math.round((payload.size * 72) / 96)} pt`
    }
    payload.bold
      ? boldDom.classList.add('active')
      : boldDom.classList.remove('active')
    payload.italic
      ? italicDom.classList.add('active')
      : italicDom.classList.remove('active')
    payload.underline
      ? underlineDom.classList.add('active')
      : underlineDom.classList.remove('active')
    payload.strikeout
      ? strikeoutDom.classList.add('active')
      : strikeoutDom.classList.remove('active')
    if (payload.color) {
      colorDom.classList.add('active')
      colorControlDom.value = payload.color
      colorSpanDom.style.backgroundColor = payload.color
    } else {
      colorDom.classList.remove('active')
      colorControlDom.value = '#000000'
      colorSpanDom.style.backgroundColor = '#000000'
    }
    if (payload.highlight) {
      highlightDom.classList.add('active')
      highlightControlDom.value = payload.highlight
      highlightSpanDom.style.backgroundColor = payload.highlight
    } else {
      highlightDom.classList.remove('active')
      highlightControlDom.value = '#ffff00'
      highlightSpanDom.style.backgroundColor = '#ffff00'
    }

    // 行布局
    leftDom.classList.remove('active')
    centerDom.classList.remove('active')
    rightDom.classList.remove('active')
    alignmentDom.classList.remove('active')
    justifyDom.classList.remove('active')
    if (payload.rowFlex && payload.rowFlex === 'right') {
      rightDom.classList.add('active')
    } else if (payload.rowFlex && payload.rowFlex === 'center') {
      centerDom.classList.add('active')
    } else if (payload.rowFlex && payload.rowFlex === 'alignment') {
      alignmentDom.classList.add('active')
    } else if (payload.rowFlex && payload.rowFlex === 'justify') {
      justifyDom.classList.add('active')
    } else {
      leftDom.classList.add('active')
    }

    // 行间距
    rowOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    const curRowMarginDom = rowOptionDom.querySelector<HTMLLIElement>(
      `[data-rowmargin='${payload.rowMargin}']`
    )
    curRowMarginDom?.classList.add('active')

    // 段落间距
    if (document.activeElement !== spacingBeforeInputDom) {
      spacingBeforeInputDom.value = `${payload.spacingBefore ?? 0}`
    }
    if (document.activeElement !== spacingAfterInputDom) {
      spacingAfterInputDom.value = `${payload.spacingAfter ?? 0}`
    }

    // 段落缩进
    const reflectIndent = (key: string, value: number) => {
      const input = indentInputMap[key]
      if (input && document.activeElement !== input) {
        input.value = `${value}`
      }
    }
    reflectIndent('indentleft', payload.indentLeft ?? 0)
    reflectIndent('indentright', payload.indentRight ?? 0)
    reflectIndent('indentfirstline', payload.indentFirstLine ?? 0)

    // 制表位（弹窗打开且未在编辑行时刷新行，避免编辑中被回显打断）
    latestTabStops = payload.tabStops || []
    if (
      spacingOptionDom.classList.contains('visible') &&
      !tabStopRowsDom.contains(document.activeElement)
    ) {
      renderTabStopRows(latestTabStops)
    }

    // 功能
    payload.undo
      ? undoDom.classList.remove('no-allow')
      : undoDom.classList.add('no-allow')
    payload.redo
      ? redoDom.classList.remove('no-allow')
      : redoDom.classList.add('no-allow')
    payload.painter
      ? painterDom.classList.add('active')
      : painterDom.classList.remove('active')

    // 标题
    titleOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    if (payload.level) {
      const curTitleDom = titleOptionDom.querySelector<HTMLLIElement>(
        `[data-level='${payload.level}']`
      )
      if (curTitleDom) {
        titleSelectDom.innerText = curTitleDom.innerText
        curTitleDom.classList.add('active')
      }
    } else {
      titleSelectDom.innerText = 'Body'
      titleOptionDom.querySelector('li:first-child')?.classList.add('active')
    }

    // 列表
    listOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    if (payload.listType) {
      listDom.classList.add('active')
      const listType = payload.listType
      const listStyle =
        payload.listType === ListType.OL ? ListStyle.DECIMAL : payload.listType
      const curListDom = listOptionDom.querySelector<HTMLLIElement>(
        `[data-list-type='${listType}'][data-list-style='${listStyle}']`
      )
      if (curListDom) {
        curListDom.classList.add('active')
      }
    } else {
      listDom.classList.remove('active')
    }

    // Comment
    commentDom
      .querySelectorAll<HTMLDivElement>('.comment-item')
      .forEach(commentItemDom => {
        commentItemDom.classList.remove('active')
      })
    if (payload.groupIds) {
      const [id] = payload.groupIds
      const activeCommentDom = commentDom.querySelector<HTMLDivElement>(
        `.comment-item[data-id='${id}']`
      )
      if (activeCommentDom) {
        activeCommentDom.classList.add('active')
        scrollIntoView(commentDom, activeCommentDom)
      }
    }
    // Comment激活状态变化时重绘连接线
    requestDrawCommentLines()

    // 行列信息
    const rangeContext = instance.command.getRangeContext()
    if (rangeContext) {
      const rowNoEl = menuRoot.querySelector<HTMLSpanElement>('.row-no')
      if (rowNoEl) rowNoEl.innerText = `${rangeContext.startRowNo + 1}`
      const colNoEl = menuRoot.querySelector<HTMLSpanElement>('.col-no')
      if (colNoEl) colNoEl.innerText = `${rangeContext.startColNo + 1}`
    }
  }

  instance.listener.visiblePageNoListChange = function (payload) {
    const text = payload.map(i => i + 1).join('、')
    const el = menuRoot.querySelector<HTMLSpanElement>('.page-no-list')
    if (el) el.innerText = text
  }

  instance.listener.pageSizeChange = function (payload) {
    const el = menuRoot.querySelector<HTMLSpanElement>('.page-size')
    if (el) el.innerText = `${payload}`
  }

  instance.listener.intersectionPageNoChange = function (payload) {
    const el = menuRoot.querySelector<HTMLSpanElement>('.page-no')
    if (el) el.innerText = `${payload + 1}`
  }

  instance.listener.pageScaleChange = function (payload) {
    menuRoot.querySelector<HTMLSpanElement>(
      '.page-scale-percentage'
    )!.innerText = `${Math.floor(payload * 10 * 10)}%`
    requestDrawCommentLines()
  }

  instance.listener.controlChange = function (payload) {
    const disableMenusInControlContext = [
      'table',
      'hyperlink',
      'separator',
      'page-break',
      'control'
    ]
    // 菜单操作权限
    disableMenusInControlContext.forEach(menu => {
      const menuDom = menuRoot.querySelector<HTMLDivElement>(
        `.menu-item__${menu}`
      )!
      payload.state === ControlState.ACTIVE
        ? menuDom.classList.add('disable')
        : menuDom.classList.remove('disable')
    })
  }

  instance.listener.pageModeChange = function (payload) {
    const activeMode = pageModeOptionsDom.querySelector<HTMLLIElement>(
      `[data-page-mode='${payload}']`
    )!
    pageModeOptionsDom
      .querySelectorAll('li')
      .forEach(li => li.classList.remove('active'))
    activeMode.classList.add('active')
    const pageModeLabel = menuRoot.querySelector<HTMLElement>('.page-mode__label')
    if (pageModeLabel) pageModeLabel.innerText = activeMode.innerText
  }

  const handleContentChange = async function () {
    hooks.onContentChange?.()
    // 字数
    const wordCount = await instance.command.getWordCount()
    menuRoot.querySelector<HTMLSpanElement>('.word-count')!.innerText = `${
      wordCount || 0
    }`
    // 目录
    if (isCatalogShow) {
      nextTick(() => {
        updateCatalog()
      })
    }
    // Comment
    nextTick(() => {
      updateComment()
    })
  }
  instance.listener.contentChange = debounce(handleContentChange, 200)
  handleContentChange()

  instance.listener.saved = function (payload) {
    console.log('elementList: ', payload)
  }

  // 9. 右键菜单注册
  // Macro：从 localStorage 恢复已保存的Macro
  const MACRO_STORAGE_KEY = 'canvas-editor:macros'
  const saved = localStorage.getItem(MACRO_STORAGE_KEY)
  if (saved) {
    instance.macro.importMacros(saved)
  }
  instance.register.contextMenuList([
    {
      name: 'Comment',
      when: payload => {
        return (
          !payload.isReadonly &&
          payload.editorHasSelection &&
          payload.zone === EditorZone.MAIN
        )
      },
      callback: (command: Command) => {
        new Dialog({
          title: 'Comment',
          data: [
            {
              type: 'textarea',
              label: 'Comment',
              height: 100,
              name: 'value',
              required: true,
              placeholder: 'Comment'
            }
          ],
          onConfirm: payload => {
            const value = payload.find(p => p.name === 'value')?.value
            if (!value) return
            const groupId = command.executeSetGroup()
            if (!groupId) return
            commentList.push({
              id: groupId,
              content: value,
              userName: 'Hufe',
              rangeText: command.getRangeText(),
              createdDate: new Date().toLocaleString()
            })
          }
        })
      }
    },
    {
      name: 'Add caption',
      icon: 'caption',
      when: payload => {
        return (
          !payload.isReadonly &&
          payload.startElement?.type === ElementType.IMAGE &&
          !payload.startElement?.imgCaption
        )
      },
      callback: (command: Command) => {
        new Dialog({
          title: 'Add caption',
          data: [
            {
              type: 'text',
              label: 'Caption',
              name: 'value',
              required: true,
              placeholder: 'Caption text. Use {imageNo} for the image number'
            }
          ],
          onConfirm: payload => {
            const value = payload.find(p => p.name === 'value')?.value
            if (!value) return
            command.executeSetImageCaption({
              value
            })
          }
        })
      }
    },
    {
      name: 'Edit caption',
      icon: 'caption',
      when: payload => {
        return (
          !payload.isReadonly &&
          payload.startElement?.type === ElementType.IMAGE &&
          !!payload.startElement?.imgCaption
        )
      },
      callback: (command: Command, context) => {
        const currentCaption = context.startElement?.imgCaption
        new Dialog({
          title: 'Edit caption',
          data: [
            {
              type: 'text',
              label: 'Caption',
              name: 'value',
              required: true,
              value: currentCaption?.value,
              placeholder: 'Caption text. Use {imageNo} for the image number'
            }
          ],
          onConfirm: payload => {
            const value = payload.find(p => p.name === 'value')?.value
            command.executeSetImageCaption({
              ...currentCaption,
              value: value || ''
            })
          }
        })
      }
    },
    {
      name: 'Signature',
      icon: 'signature',
      when: payload => {
        return !payload.isReadonly && payload.editorTextFocus
      },
      callback: (command: Command) => {
        command.executeSignature({ locale: 'en' })
      }
    },
    {
      name: 'Clean up formatting',
      icon: 'word-tool',
      when: payload => {
        return !payload.isReadonly
      },
      callback: (command: Command) => {
        command.executeWordTool()
      }
    },
    {
      name: 'Clear ink',
      when: payload => {
        return payload.options.mode === EditorMode.GRAFFITI
      },
      callback: (command: Command) => {
        command.executeClearGraffiti()
      }
    },
    {
      name: 'Macro',
      when: payload => !payload.isReadonly,
      childMenus: [
        {
          name: 'Record macro',
          icon: 'record',
          when: () => !instance.macro.isRecording(),
          callback: () => {
            instance.macro.startRecording()
          }
        },
        {
          name: 'Stop recording',
          icon: 'stop',
          when: () => instance.macro.isRecording(),
          callback: () => {
            new Dialog({
              title: 'Save macro',
              data: [
                {
                  type: 'text',
                  label: 'Name',
                  name: 'name',
                  required: true,
                  placeholder: 'Macro name'
                }
              ],
              onConfirm: payload => {
                const name = payload.find(p => p.name === 'name')?.value
                if (!name) return
                const macro = instance.macro.stopRecording(name)
                if (!macro) return
                localStorage.setItem(
                  MACRO_STORAGE_KEY,
                  instance.macro.exportMacros()
                )
              },
              onCancel: () => {
                instance.macro.cancelRecording()
              }
            })
          }
        },
        {
          name: 'Play macro',
          when: () =>
            !instance.macro.isRecording() &&
            instance.macro.getMacros().length > 0,
          callback: () => {
            const macros = instance.macro.getMacros()
            new Dialog({
              title: 'Play macro',
              data: [
                {
                  type: 'select',
                  label: 'Macro',
                  name: 'macroId',
                  required: true,
                  options: macros.map(m => ({
                    label: `${m.name} (${m.type})`,
                    value: m.id
                  }))
                }
              ],
              onConfirm: async payload => {
                const id = payload.find(p => p.name === 'macroId')?.value
                if (!id) return
                await instance.macro.play(id)
              }
            })
          }
        },
        {
          name: 'Manage macros',
          when: () =>
            !instance.macro.isRecording() &&
            instance.macro.getMacros().length > 0,
          callback: () => {
            const macros = instance.macro.getMacros()
            new Dialog({
              title: 'Manage macros',
              data: [
                {
                  type: 'select',
                  label: 'Macro to delete',
                  name: 'macroId',
                  options: macros.map(m => ({
                    label: `${m.name} (${m.type})`,
                    value: m.id
                  }))
                }
              ],
              onConfirm: payload => {
                const id = payload.find(p => p.name === 'macroId')?.value
                if (!id) return
                if (instance.macro.removeMacro(id)) {
                  localStorage.setItem(
                    MACRO_STORAGE_KEY,
                    instance.macro.exportMacros()
                  )
                }
              }
            })
          }
        }
      ]
    }
  ])

  // 10. 快捷键注册
  instance.register.shortcutList([
    {
      key: KeyMap.P,
      mod: true,
      isGlobal: true,
      callback: (command: Command) => {
        command.executePrint()
      }
    },
    {
      key: KeyMap.F,
      mod: true,
      isGlobal: true,
      callback: (command: Command) => {
        const text = command.getRangeText()
        searchDom.click()
        if (text) {
          searchInputDom.value = text
          instance.command.executeSearch(text)
          setSearchResult()
        }
      }
    },
    {
      key: KeyMap.MINUS,
      ctrl: true,
      isGlobal: true,
      callback: (command: Command) => {
        command.executePageScaleMinus()
      }
    },
    {
      key: KeyMap.EQUAL,
      ctrl: true,
      isGlobal: true,
      callback: (command: Command) => {
        command.executePageScaleAdd()
      }
    },
    {
      key: KeyMap.ZERO,
      ctrl: true,
      isGlobal: true,
      callback: (command: Command) => {
        command.executePageScaleRecovery()
      }
    }
  ])

  return () => {
    cleanups.forEach(fn => fn())
  }
}
