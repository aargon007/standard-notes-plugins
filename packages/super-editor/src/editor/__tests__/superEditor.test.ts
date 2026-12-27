import { registerCodeHighlighting } from '@lexical/code-prism';
import { createEditor } from 'lexical';
import { describe, expect, it } from 'vitest';
import { $buildStarterNote, EDITOR_NODES } from '../editorCommands.ts';
import {
  estimateDataUrlBytes,
  fitWithinBounds,
  formatBytes,
} from '../imageCompression.ts';
import {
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
});
