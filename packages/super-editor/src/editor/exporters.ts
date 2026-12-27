import { $generateHtmlFromNodes } from '@lexical/html';
import { $convertFromMarkdownString, $convertToMarkdownString } from '@lexical/markdown';
import type { LexicalEditor } from 'lexical';
import { SUPER_MARKDOWN_TRANSFORMERS } from './markdownTransformers.ts';

export function exportNoteAsMarkdown(editor: LexicalEditor): string {
  let md = '';
  editor.getEditorState().read(() => {
    md = $convertToMarkdownString(SUPER_MARKDOWN_TRANSFORMERS);
  });
  return md;
}

export function exportNoteAsHtml(editor: LexicalEditor, title = 'Standard Notes Export'): string {
  let body = '';
  editor.getEditorState().read(() => {
    body = $generateHtmlFromNodes(editor, null);
  });
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: http: data:; base-uri 'none'; form-action 'none';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; max-width: 780px; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.65; color: #1c1f24; }
    pre { background: #f4f5f7; padding: 1rem; border-radius: 8px; overflow-x: auto; }
    blockquote { border-left: 3px solid #cfd4dd; margin: 1rem 0; padding: 0.25rem 1rem; color: #5b6270; }
    table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
    th, td { border: 1px solid #dfe2e8; padding: 0.5rem 0.75rem; text-align: left; }
    th { background: #f4f5f7; }
    img { max-width: 100%; border-radius: 6px; }
    aside[data-callout-variant] { padding: 0.75rem 1rem; border-radius: 8px; border-left: 4px solid #086dd6; background: #eef5ff; margin: 1rem 0; }
    details { border: 1px solid #dfe2e8; border-radius: 8px; padding: 0.5rem 0.85rem; margin: 0.75rem 0; }
    summary { font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
${body}
</body>
</html>
`;
}

export function importMarkdownIntoEditor(editor: LexicalEditor, markdown: string): void {
  editor.update(() => {
    $convertFromMarkdownString(markdown, SUPER_MARKDOWN_TRANSFORMERS);
  });
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
