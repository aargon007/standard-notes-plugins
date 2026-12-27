import { $createHorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import {
  $createCodeNode,
  CodeHighlightNode,
  CodeNode,
} from '@lexical/code';
import {
  $createLinkNode,
  AutoLinkNode,
  LinkNode,
} from '@lexical/link';
import {
  $createListItemNode,
  $createListNode,
  ListItemNode,
  ListNode,
} from '@lexical/list';
import {
  $createHeadingNode,
  $createQuoteNode,
  HeadingNode,
  QuoteNode,
} from '@lexical/rich-text';
import {
  $createTableCellNode,
  $createTableNode,
  $createTableRowNode,
  TableCellHeaderStates,
  TableCellNode,
  TableNode,
  TableRowNode,
} from '@lexical/table';
import {
  $createParagraphNode,
  $createTextNode,
  $getSelection,
  $isRangeSelection,
  $isRootOrShadowRoot,
  $insertNodes,
  $getRoot,
  createCommand,
  LexicalCommand,
  LexicalEditor,
  type LexicalNode,
} from 'lexical';
import { $setBlocksType } from '@lexical/selection';
import {
  $createCalloutNode,
  CalloutNode,
  type CalloutVariant,
} from './nodes/CalloutNode.ts';
import {
  $createCollapsibleContainerNode,
  $createCollapsibleContentNode,
  $createCollapsibleTitleNode,
  CollapsibleContainerNode,
  CollapsibleContentNode,
  CollapsibleTitleNode,
} from './nodes/CollapsibleNodes.ts';
import {
  $createImageNode,
  ImageNode,
} from './nodes/ImageNode.tsx';
import {
  LinkBookmarkNode,
  LinkMentionNode,
} from './nodes/LinkCardNodes.tsx';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';

export const EDITOR_NODES = [
  HeadingNode,
  QuoteNode,
  ListNode,
  ListItemNode,
  CodeNode,
  CodeHighlightNode,
  LinkNode,
  AutoLinkNode,
  TableNode,
  TableRowNode,
  TableCellNode,
  HorizontalRuleNode,
  CalloutNode,
  CollapsibleContainerNode,
  CollapsibleTitleNode,
  CollapsibleContentNode,
  ImageNode,
  LinkMentionNode,
  LinkBookmarkNode,
];

export const INSERT_CALLOUT_COMMAND: LexicalCommand<CalloutVariant> = createCommand(
  'INSERT_CALLOUT_COMMAND',
);

export const INSERT_COLLAPSIBLE_COMMAND: LexicalCommand<void> = createCommand(
  'INSERT_COLLAPSIBLE_COMMAND',
);

export const INSERT_IMAGE_COMMAND: LexicalCommand<{
  src: string;
  alt?: string;
  caption?: string;
  width?: number | null;
}> = createCommand('INSERT_IMAGE_COMMAND');

export const INSERT_TABLE_COMMAND: LexicalCommand<{
  rows: number;
  columns: number;
}> = createCommand('INSERT_TABLE_COMMAND');

export function formatHeading(editor: LexicalEditor, tag: 'h1' | 'h2' | 'h3') {
  editor.update(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      $setBlocksType(selection, () => $createHeadingNode(tag));
    }
  });
}

export function formatParagraph(editor: LexicalEditor) {
  editor.update(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      $setBlocksType(selection, () => $createParagraphNode());
    }
  });
}

export function formatQuote(editor: LexicalEditor) {
  editor.update(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      $setBlocksType(selection, () => $createQuoteNode());
    }
  });
}

export function formatCodeBlock(editor: LexicalEditor, language = 'typescript') {
  editor.update(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      $setBlocksType(selection, () => $createCodeNode(language));
    }
  });
}

export function insertCallout(editor: LexicalEditor, variant: CalloutVariant = 'info') {
  editor.update(() => {
    const callout = $createCalloutNode(variant);
    const paragraph = $createParagraphNode();
    callout.append(paragraph);
    insertTopLevelOrAfter(callout);
    if (!callout.getNextSibling()) {
      callout.insertAfter($createParagraphNode());
    }
    paragraph.selectStart();
  });
}

export function insertCollapsible(editor: LexicalEditor) {
  editor.update(() => {
    const container = $createCollapsibleContainerNode(true);
    const title = $createCollapsibleTitleNode();
    title.append($createTextNode('Toggle heading'));
    const content = $createCollapsibleContentNode();
    const body = $createParagraphNode();
    content.append(body);
    container.append(title, content);
    insertTopLevelOrAfter(container);
    if (!container.getNextSibling()) {
      container.insertAfter($createParagraphNode());
    }
    title.selectEnd();
  });
}

export function insertDivider(editor: LexicalEditor) {
  editor.update(() => {
    const hr = $createHorizontalRuleNode();
    const after = $createParagraphNode();
    insertTopLevelOrAfter(hr);
    hr.insertAfter(after);
    after.selectStart();
  });
}

export function insertSimpleTable(editor: LexicalEditor, rows = 3, columns = 3) {
  editor.update(() => {
    const table = $createTableNode();
    let firstParagraph: ReturnType<typeof $createParagraphNode> | null = null;
    for (let r = 0; r < rows; r += 1) {
      const row = $createTableRowNode();
      for (let c = 0; c < columns; c += 1) {
        const headerState = r === 0 ? TableCellHeaderStates.ROW : TableCellHeaderStates.NO_STATUS;
        const cell = $createTableCellNode(headerState);
        const paragraph = $createParagraphNode();
        if (!firstParagraph) firstParagraph = paragraph;
        cell.append(paragraph);
        row.append(cell);
      }
      table.append(row);
    }
    const after = $createParagraphNode();
    insertTopLevelOrAfter(table);
    table.insertAfter(after);
    if (firstParagraph) {
      firstParagraph.selectStart();
    }
  });
}

export function insertImage(
  editor: LexicalEditor,
  payload: { src: string; alt?: string; caption?: string; width?: number | null },
) {
  editor.update(() => {
    const imageNode = $createImageNode(payload);
    const after = $createParagraphNode();
    $insertNodes([imageNode, after]);
    after.selectStart();
  });
}

export function insertDateText(editor: LexicalEditor, includeTime = false) {
  editor.update(() => {
    const now = new Date();
    const formatted = includeTime
      ? now.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
      : now.toLocaleDateString(undefined, { dateStyle: 'long' });
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      selection.insertText(formatted);
    }
  });
}

function insertTopLevelOrAfter(node: LexicalNode) {
  const selection = $getSelection();
  if ($isRangeSelection(selection)) {
    const anchor = selection.anchor.getNode();
    if (anchor.getType() === 'root') {
      const root = $getRoot();
      const firstChild = root.getFirstChild();
      if (
        root.getChildrenSize() === 1 &&
        firstChild &&
        firstChild.getType() === 'paragraph' &&
        firstChild.getTextContent().trim() === ''
      ) {
        firstChild.replace(node);
        return;
      }
      root.append(node);
      return;
    }
    let topLevel: LexicalNode = anchor;
    while (topLevel.getParent() && !$isRootOrShadowRoot(topLevel.getParent())) {
      topLevel = topLevel.getParentOrThrow();
    }
    if (topLevel.getType() === 'root') {
      $getRoot().append(node);
      return;
    }
    if (topLevel.getType() === 'paragraph' && topLevel.getTextContent().trim() === '') {
      topLevel.replace(node);
      return;
    }
    topLevel.insertAfter(node);
    return;
  }
  $getRoot().append(node);
}

export function $populateFromPlainText(text: string) {
  const root = $getRoot();
  root.clear();
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const p = $createParagraphNode();
    if (line.length > 0) {
      p.append($createTextNode(line));
    }
    root.append(p);
  }
  if (root.getChildrenSize() === 0) {
    root.append($createParagraphNode());
  }
}

export function $buildStarterNote() {
  const root = $getRoot();
  root.clear();

  const h1 = $createHeadingNode('h1');
  h1.append($createTextNode('Welcome to Super Editor'));
  root.append(h1);

  const intro = $createParagraphNode();
  intro.append(
    $createTextNode('A fast, custom Standard Notes block editor built with '),
    $createTextNode('Lexical').toggleFormat('bold'),
    $createTextNode('. Type '),
    $createTextNode('/').toggleFormat('code'),
    $createTextNode(' on any line for commands, or try Markdown shortcuts like '),
    $createTextNode('# '),
    $createTextNode(', '),
    $createTextNode('[] '),
    $createTextNode(', and '),
    $createTextNode('> ').toggleFormat('code'),
    $createTextNode('.'),
  );
  root.append(intro);

  const callout = $createCalloutNode('tip');
  const calloutText = $createParagraphNode();
  calloutText.append(
    $createTextNode('Runs completely inside Standard Notes with automatic theme inheritance and compressed inline image support.'),
  );
  callout.append(calloutText);
  root.append(callout);

  const h2 = $createHeadingNode('h2');
  h2.append($createTextNode('Checklist'));
  root.append(h2);

  const checklist = $createListNode('check');
  const item1 = $createListItemNode(true);
  item1.append($createTextNode('Install custom plugin via ext.json'));
  const item2 = $createListItemNode(false);
  item2.append($createTextNode('Try slash commands, tables, toggles & code blocks'));
  const item3 = $createListItemNode(false);
  item3.append($createTextNode('Paste or drop an image (auto-compressed)'));
  checklist.append(item1, item2, item3);
  root.append(checklist);

  const toggle = $createCollapsibleContainerNode(false);
  const toggleTitle = $createCollapsibleTitleNode();
  toggleTitle.append($createTextNode('Collapsible section (click the chevron to expand)'));
  const toggleContent = $createCollapsibleContentNode();
  const toggleBody = $createParagraphNode();
  toggleBody.append($createTextNode('Nested content lives cleanly inside collapsible blocks.'));
  toggleContent.append(toggleBody);
  toggle.append(toggleTitle, toggleContent);
  root.append(toggle);

  const code = $createCodeNode('typescript');
  code.append($createTextNode(`// Quick snippet with syntax highlighting\nexport const hello = (name: string) => \`Hi, \${name}!\`;`));
  root.append(code);

  const table = $createTableNode();
  const headers = ['Block', 'Shortcut'];
  const rows = [
    ['Heading 1', '# + Space'],
    ['Checklist', '[] + Space'],
    ['Divider', '--- + Enter'],
  ];
  const headerRow = $createTableRowNode();
  for (const text of headers) {
    const cell = $createTableCellNode(TableCellHeaderStates.ROW);
    const p = $createParagraphNode();
    p.append($createTextNode(text));
    cell.append(p);
    headerRow.append(cell);
  }
  table.append(headerRow);
  for (const r of rows) {
    const row = $createTableRowNode();
    for (const text of r) {
      const cell = $createTableCellNode(TableCellHeaderStates.NO_STATUS);
      const p = $createParagraphNode();
      p.append($createTextNode(text));
      cell.append(p);
      row.append(cell);
    }
    table.append(row);
  }
  root.append(table);

  const quote = $createQuoteNode();
  quote.append($createTextNode('Note links work too: '));
  const link = $createLinkNode('https://github.com/standardnotes/plugins', {
    target: '_blank',
    rel: 'noopener noreferrer',
  });
  link.append($createTextNode('standardnotes/plugins'));
  quote.append(link);
  root.append(quote);

  root.append($createHorizontalRuleNode());
  const tail = $createParagraphNode();
  tail.append($createTextNode('Switch themes, toggle locked mode, or test mobile layout in the dev host bar above.'));
  root.append(tail);
}
