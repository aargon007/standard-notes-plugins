export const SUPER_EDITOR_FORMAT = 'custom-super-editor';
export const SUPER_EDITOR_VERSION = 1;

export interface SuperNoteEnvelope {
  format: typeof SUPER_EDITOR_FORMAT;
  version: number;
  lexicalState: Record<string, unknown>;
}

export type ParsedIncomingNote =
  | { kind: 'empty' }
  | { kind: 'envelope'; envelope: SuperNoteEnvelope }
  | { kind: 'raw-lexical'; lexicalState: Record<string, unknown> }
  | { kind: 'plain-text'; text: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseIncomingNote(raw: string): ParsedIncomingNote {
  if (!raw || raw.trim().length === 0) {
    return { kind: 'empty' };
  }

  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRecord(parsed)) {
        if (
          parsed.format === SUPER_EDITOR_FORMAT &&
          typeof parsed.version === 'number' &&
          isRecord(parsed.lexicalState)
        ) {
          return {
            kind: 'envelope',
            envelope: {
              format: SUPER_EDITOR_FORMAT,
              version: parsed.version,
              lexicalState: parsed.lexicalState,
            },
          };
        }

        // Also gracefully load raw Lexical JSON (for interoperability with Lexical-based exports)
        if (isRecord(parsed.root) && parsed.root.type === 'root' && Array.isArray(parsed.root.children)) {
          return { kind: 'raw-lexical', lexicalState: parsed };
        }
      }
    } catch {
      // Not JSON — fall back to plain text
    }
  }

  return { kind: 'plain-text', text: raw };
}

export function serializeToEnvelope(lexicalState: Record<string, unknown>): string {
  const envelope: SuperNoteEnvelope = {
    format: SUPER_EDITOR_FORMAT,
    version: SUPER_EDITOR_VERSION,
    lexicalState,
  };
  return JSON.stringify(envelope);
}

function collectNodeText(node: unknown, parts: string[]): void {
  if (!isRecord(node)) return;

  const type = node.type;
  if (type === 'link-mention' || type === 'link-bookmark') {
    const label =
      (typeof node.title === 'string' && node.title.trim()) ||
      (typeof node.url === 'string' && node.url.trim()) ||
      'Link';
    parts.push(`${label} `);
    return;
  }

  if (type === 'image') {
    const alt = typeof node.alt === 'string' && node.alt.trim() ? node.alt.trim() : '';
    const caption = typeof node.caption === 'string' && node.caption.trim() ? node.caption.trim() : '';
    const label = caption || alt || 'Image';
    parts.push(`[${label}]`);
    return;
  }

  if (typeof node.text === 'string' && node.text.length > 0) {
    parts.push(node.text);
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      collectNodeText(child, parts);
    }
    if (
      type === 'paragraph' ||
      type === 'heading' ||
      type === 'listitem' ||
      type === 'quote' ||
      type === 'code' ||
      type === 'collapsible-title' ||
      type === 'tablecell'
    ) {
      parts.push(' ');
    }
  }
}

export function extractPreviewFromLexicalJson(
  lexicalState: Record<string, unknown>,
  maxLength = 160,
): string {
  const parts: string[] = [];
  collectNodeText(lexicalState.root, parts);
  return truncatePreview(parts.join(''), maxLength);
}

export function truncatePreview(text: string, maxLength = 160): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  const sliced = normalized.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${cutoff.trimEnd()}…`;
}

export function extractPreviewFromRawNote(raw: string, maxLength = 160): string {
  const parsed = parseIncomingNote(raw);
  if (parsed.kind === 'empty') return '';
  if (parsed.kind === 'envelope') {
    return extractPreviewFromLexicalJson(parsed.envelope.lexicalState, maxLength);
  }
  if (parsed.kind === 'raw-lexical') {
    return extractPreviewFromLexicalJson(parsed.lexicalState, maxLength);
  }
  return truncatePreview(parsed.text, maxLength);
}
