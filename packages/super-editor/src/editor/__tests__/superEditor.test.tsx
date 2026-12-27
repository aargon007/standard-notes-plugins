import { registerCodeHighlighting } from '@lexical/code-prism';
import { $createTableNodeWithDimensions, TableNode } from '@lexical/table';
import { $getRoot, createEditor } from 'lexical';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { App } from '../../App.tsx';
import { $buildStarterNote, EDITOR_NODES, insertCallout, insertCollapsible } from '../editorCommands.ts';
import { exportNoteAsHtml, exportNoteAsMarkdown } from '../exporters.ts';
import { $createLinkBookmarkNode, $createLinkMentionNode } from '../nodes/LinkCardNodes.tsx';
import {
  estimateDataUrlBytes,
  fitWithinBounds,
  formatBytes,
} from '../imageCompression.ts';
import {
  deriveLinkMeta,
  isSafeLinkUrl,
  normalizePromptLinkUrl,
  sanitizeImageSrc,
  sanitizeLinkUrl,
} from '../sanitize.ts';
import {
  extractPreviewFromRawNote,
  parseIncomingNote,
  serializeToEnvelope,
  SUPER_EDITOR_FORMAT,
  SUPER_EDITOR_VERSION,
  truncatePreview,
} from '../serialization.ts';

describe('serialization', () => {
  it('parses empty notes safely', () => {
    expect(parseIncomingNote('')).toEqual({ kind: 'empty' });
    expect(parseIncomingNote('   \n  ')).toEqual({ kind: 'empty' });
  });

  it('detects plain text notes without failing', () => {
    const raw = 'Hello Standard Notes\nSecond line';
    expect(parseIncomingNote(raw)).toEqual({ kind: 'plain-text', text: raw });
  });

  it('round-trips versioned envelope JSON', () => {
    const lexicalState = {
      root: {
        type: 'root',
        version: 1,
        children: [
          {
            type: 'heading',
            tag: 'h1',
            version: 1,
            children: [{ type: 'text', text: 'Roadmap', version: 1 }],
          },
          {
            type: 'paragraph',
            version: 1,
            children: [{ type: 'text', text: 'Build custom Super Editor', version: 1 }],
          },
          {
            type: 'image',
            src: 'data:image/webp;base64,AAAABBBB',
            alt: 'Architecture diagram',
            caption: '',
            width: null,
            version: 1,
          },
        ],
      },
    };

    const serialized = serializeToEnvelope(lexicalState);
    const parsed = parseIncomingNote(serialized);

    expect(parsed.kind).toBe('envelope');
    if (parsed.kind === 'envelope') {
      expect(parsed.envelope.format).toBe(SUPER_EDITOR_FORMAT);
      expect(parsed.envelope.version).toBe(SUPER_EDITOR_VERSION);
      expect(parsed.envelope.lexicalState).toEqual(lexicalState);
    }

    const preview = extractPreviewFromRawNote(serialized);
    expect(preview).toBe('Roadmap Build custom Super Editor [Architecture diagram]');
    expect(preview).not.toContain('data:image');
  });

  it('loads raw Lexical JSON gracefully', () => {
    const rawLexical = JSON.stringify({
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'text', text: 'Imported from Lexical' }],
          },
        ],
      },
    });

    const parsed = parseIncomingNote(rawLexical);
    expect(parsed.kind).toBe('raw-lexical');
    expect(extractPreviewFromRawNote(rawLexical)).toBe('Imported from Lexical');
  });

  it('truncates long previews cleanly at word boundary', () => {
    const text = 'word '.repeat(50).trim();
    const preview = truncatePreview(text, 40);
    expect(preview.length).toBeLessThanOrEqual(41);
    expect(preview.endsWith('…')).toBe(true);
  });
});

describe('imageCompression helpers', () => {
  it('fits images proportionally within max bounds without upscaling', () => {
    expect(fitWithinBounds(2560, 1440, 1280, 1280)).toEqual({ width: 1280, height: 720 });
    expect(fitWithinBounds(800, 1600, 1280, 1280)).toEqual({ width: 640, height: 1280 });
    expect(fitWithinBounds(400, 300, 1280, 1280)).toEqual({ width: 400, height: 300 });
  });

  it('estimates base64 data URL size accurately', () => {
    const dataUrl = 'data:image/webp;base64,' + 'A'.repeat(400);
    expect(estimateDataUrlBytes(dataUrl)).toBe(300);
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');
  });
});

describe('Lexical editor registration', () => {
  it('registers all nodes required by CodeHighlightPlugin and starter note', () => {
    const editor = createEditor({
      namespace: 'TestSuperEditor',
      nodes: EDITOR_NODES,
      onError: (err) => {
        throw err;
      },
    });
    const unregister = registerCodeHighlighting(editor);
    editor.update(
      () => {
        $buildStarterNote();
      },
      { discrete: true },
    );
    const json = editor.getEditorState().toJSON() as unknown as Record<string, unknown>;
    const preview = extractPreviewFromRawNote(serializeToEnvelope(json));
    expect(preview).toContain('Welcome to Super Editor');
    unregister();
  });
});

describe('URL sanitization', () => {
  it('allows only safe link schemes and blocks javascript/data URLs', () => {
    expect(sanitizeLinkUrl('https://example.com')).toBe('https://example.com');
    expect(sanitizeLinkUrl('http://example.com')).toBe('http://example.com');
    expect(sanitizeLinkUrl('mailto:hi@example.com')).toBe('mailto:hi@example.com');
    expect(sanitizeLinkUrl('#section')).toBe('#section');
    expect(sanitizeLinkUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeLinkUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(isSafeLinkUrl('javascript:void(0)')).toBe(false);
    expect(normalizePromptLinkUrl('javascript:alert(1)')).toBeNull();
    expect(normalizePromptLinkUrl('example.com')).toBe('https://example.com');
  });

  it('allows only https/http URLs and base64 raster data images', () => {
    expect(sanitizeImageSrc('https://example.com/a.png')).toBe('https://example.com/a.png');
    expect(sanitizeImageSrc('data:image/webp;base64,AAAABBBB==')).toBe(
      'data:image/webp;base64,AAAABBBB==',
    );
    expect(sanitizeImageSrc('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(sanitizeImageSrc('data:text/html;base64,PHNjcmlwdD4=')).toBeNull();
    expect(sanitizeImageSrc('javascript:alert(1)')).toBeNull();
  });

  it('derives clean local metadata for mention and preview cards', () => {
    expect(deriveLinkMeta('https://github.com/standardnotes/plugins')).toEqual({
      domain: 'github.com',
      title: 'standardnotes/plugins',
    });
    expect(deriveLinkMeta('https://www.example.com/docs/getting-started.html')).toEqual({
      domain: 'example.com',
      title: 'Getting started',
    });
    expect(deriveLinkMeta('mailto:hi@example.com')).toEqual({
      domain: 'email',
      title: 'hi@example.com',
    });
  });
});

describe('Full App regression (no hang on Starter, Empty, Table, or Insert Link)', () => {
  it('mounts Starter, switches to Empty, inserts a Table, and inserts a Link without looping', async () => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    if (!window.matchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        value: () => ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
      });
    }
    if (!Range.prototype.getBoundingClientRect) {
      Range.prototype.getBoundingClientRect = () => new DOMRect();
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const findBtn = (text: string) =>
      Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes(text),
      )!;

    await act(async () => {
      root.render(<App />);
    });
    expect(container.textContent).toContain('Welcome to Super Editor');

    await act(async () => {
      findBtn('Empty').click();
    });
    expect(container.textContent).toContain('0 words');

    await act(async () => {
      (container.querySelector('button[title="Insert block"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Insert 3 by 3 table"]') as HTMLButtonElement).click();
    });
    expect(container.querySelectorAll('table').length).toBe(1);

    await act(async () => {
      (container.querySelector('button[title*="Insert / Edit Link"]') as HTMLButtonElement).click();
    });
    const urlInput = container.querySelector('input[placeholder="https://example.com"]') as HTMLInputElement;
    const textInput = container.querySelector('input[placeholder="Link label"]') as HTMLInputElement;
    const setVal = (el: HTMLInputElement, v: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await act(async () => {
      setVal(urlInput, 'https://example.com');
      setVal(textInput, 'Example');
    });
    await act(async () => {
      (container.querySelector('form button[type="submit"]') as HTMLButtonElement).click();
    });

    expect(container.querySelector('a[href="https://example.com"]')?.textContent).toBe('Example');

    // Insert Mention link
    await act(async () => {
      (container.querySelector('button[title*="Insert / Edit Link"]') as HTMLButtonElement).click();
    });
    const mentionTab = Array.from(container.querySelectorAll('.se-link-mode-tabs button')).find((b) =>
      b.textContent?.includes('Mention'),
    ) as HTMLButtonElement;
    await act(async () => {
      mentionTab.click();
    });
    const urlInput2 = container.querySelector('input[placeholder="https://example.com"]') as HTMLInputElement;
    await act(async () => {
      setVal(urlInput2, 'https://github.com/standardnotes/plugins');
    });
    await act(async () => {
      (container.querySelector('form button[type="submit"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('.se-link-mention')?.textContent).toContain('github.com');

    // Insert Preview card
    await act(async () => {
      (container.querySelector('button[title*="Insert / Edit Link"]') as HTMLButtonElement).click();
    });
    const previewTab = Array.from(container.querySelectorAll('.se-link-mode-tabs button')).find((b) =>
      b.textContent?.includes('Preview'),
    ) as HTMLButtonElement;
    await act(async () => {
      previewTab.click();
    });
    const urlInput3 = container.querySelector('input[placeholder="https://example.com"]') as HTMLInputElement;
    await act(async () => {
      setVal(urlInput3, 'https://standardnotes.com/features');
    });
    await act(async () => {
      (container.querySelector('form button[type="submit"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('.se-link-card')).not.toBeNull();

    // Outline, Find & Replace, Locked mode, and Theme toggle smoke checks
    await act(async () => {
      (container.querySelector('button[title="Toggle Outline / Table of Contents"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('.se-outline')).not.toBeNull();

    await act(async () => {
      (container.querySelector('button[title*="Find & Replace"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('.se-find-bar')).not.toBeNull();

    await act(async () => {
      findBtn('Unlocked').click();
    });
    expect(container.querySelector('.se-banner-locked')).not.toBeNull();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  }, 5000);

  it('round-trips Lexical 0.54 table colWidths, link cards, and exports safe HTML/Markdown', () => {
    const editor = createEditor({
      namespace: 'ExportRegression',
      nodes: EDITOR_NODES,
      onError: (err) => {
        throw err;
      },
    });
    const unregister = registerCodeHighlighting(editor);
    editor.update(
      () => {
        $buildStarterNote();
        const root = $getRoot();
        const table = $createTableNodeWithDimensions(2, 2);
        table.setColWidths([260, 420]);
        root.append(table);
        root.append($createLinkBookmarkNode({ url: 'https://example.com', title: 'Example Card', description: 'Saved preview' }));
        const p = root.getLastChild();
        void p;
        const mention = $createLinkMentionNode({ url: 'https://github.com/standardnotes/plugins', title: 'SN Plugins' });
        const last = root.getFirstChild();
        if (last && 'append' in last && typeof last.append === 'function') {
          last.append(mention);
        }
      },
      { discrete: true },
    );

    const serialized = serializeToEnvelope(
      editor.getEditorState().toJSON() as unknown as Record<string, unknown>,
    );
    const parsed = parseIncomingNote(serialized);
    expect(parsed.kind).toBe('envelope');

    // Re-parse into fresh editor and verify colWidths + custom link nodes survive
    const editor2 = createEditor({
      namespace: 'ExportRegression2',
      nodes: EDITOR_NODES,
      onError: (err) => {
        throw err;
      },
    });
    if (parsed.kind === 'envelope') {
      const next = editor2.parseEditorState(JSON.stringify(parsed.envelope.lexicalState));
      editor2.setEditorState(next);
    }
    editor2.getEditorState().read(() => {
      const tables = $getRoot().getChildren().filter((n) => n instanceof TableNode) as TableNode[];
      expect(tables[tables.length - 1].getColWidths()).toEqual([260, 420]);
    });

    const preview = extractPreviewFromRawNote(serialized, 1500);
    expect(preview).toContain('SN Plugins');
    expect(preview).toContain('Example Card');

    const md = exportNoteAsMarkdown(editor2);
    expect(md).toContain('# Welcome to Super Editor');
    expect(md).toContain('Install custom plugin via ext.json');

    const html = exportNoteAsHtml(editor2, 'Test <Export>');
    expect(html).toContain('Content-Security-Policy');
    expect(html).not.toContain('script-src');
    expect(html).toContain('Test &lt;Export&gt;');
    expect(html).toContain('Example Card');
    expect(html).toContain('SN Plugins');

    unregister();
  });

  it('always creates a trailing paragraph after Collapsible Toggle and Callout', async () => {
    const editor = createEditor({
      namespace: 'TrailingParagraphTest',
      nodes: EDITOR_NODES,
      onError: (err) => {
        throw err;
      },
    });

    insertCollapsible(editor);
    await new Promise<void>((r) => queueMicrotask(() => r()));
    editor.getEditorState().read(() => {
      const children = $getRoot().getChildren();
      expect(children.map((n) => n.getType())).toEqual(['collapsible-container', 'paragraph']);
    });

    editor.update(
      () => {
        $getRoot().clear();
      },
      { discrete: true },
    );
    insertCallout(editor, 'info');
    await new Promise<void>((r) => queueMicrotask(() => r()));
    editor.getEditorState().read(() => {
      const children = $getRoot().getChildren();
      expect(children.map((n) => n.getType())).toEqual(['callout', 'paragraph']);
    });
  });
});
