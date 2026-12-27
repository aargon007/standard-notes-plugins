import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot, $isTextNode, type LexicalNode } from 'lexical';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

function collectTextNodes(node: LexicalNode, acc: LexicalNode[]) {
  if ($isTextNode(node)) {
    acc.push(node);
    return;
  }
  if ('getChildren' in node && typeof node.getChildren === 'function') {
    for (const child of node.getChildren() as LexicalNode[]) {
      collectTextNodes(child, acc);
    }
  }
}

export function FindReplaceBar({
  open,
  disabled,
  onClose,
}: {
  open: boolean;
  disabled: boolean;
  onClose: () => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matchCount, setMatchCount] = useState(0);
  const [matchIndex, setMatchIndex] = useState(0);

  const countMatches = useCallback(() => {
    if (!query) {
      setMatchCount(0);
      setMatchIndex(0);
      return 0;
    }
    let count = 0;
    editor.getEditorState().read(() => {
      const nodes: LexicalNode[] = [];
      collectTextNodes($getRoot(), nodes);
      const needle = caseSensitive ? query : query.toLowerCase();
      for (const n of nodes) {
        const hay = caseSensitive ? n.getTextContent() : n.getTextContent().toLowerCase();
        let idx = 0;
        while ((idx = hay.indexOf(needle, idx)) !== -1) {
          count += 1;
          idx += Math.max(1, needle.length);
        }
      }
    });
    setMatchCount(count);
    setMatchIndex((prev) => (count === 0 ? 0 : Math.min(prev, count - 1)));
    return count;
  }, [caseSensitive, editor, query]);

  useEffect(() => {
    if (!open) return;
    countMatches();
    return editor.registerUpdateListener(() => {
      countMatches();
    });
  }, [countMatches, editor, open]);

  const jumpToMatch = (targetIdx: number) => {
    if (!query) return;
    const total = countMatches();
    if (total === 0) return;
    const wrapped = ((targetIdx % total) + total) % total;
    setMatchIndex(wrapped);

    const rootEl = editor.getRootElement();
    if (!rootEl) return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    const needle = caseSensitive ? query : query.toLowerCase();
    let seen = 0;
    let current = walker.nextNode();
    while (current) {
      const raw = current.textContent ?? '';
      const hay = caseSensitive ? raw : raw.toLowerCase();
      let idx = 0;
      while ((idx = hay.indexOf(needle, idx)) !== -1) {
        if (seen === wrapped) {
          const range = document.createRange();
          range.setStart(current, idx);
          range.setEnd(current, idx + query.length);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
          (current.parentElement ?? rootEl).scrollIntoView({ block: 'center', behavior: 'smooth' });
          return;
        }
        seen += 1;
        idx += Math.max(1, needle.length);
      }
      current = walker.nextNode();
    }
  };

  const replaceCurrent = () => {
    if (disabled || !query) return;
    editor.update(() => {
      const nodes: LexicalNode[] = [];
      collectTextNodes($getRoot(), nodes);
      const needle = caseSensitive ? query : query.toLowerCase();
      let seen = 0;
      for (const n of nodes) {
        if (!$isTextNode(n)) continue;
        const raw = n.getTextContent();
        const hay = caseSensitive ? raw : raw.toLowerCase();
        let idx = 0;
        while ((idx = hay.indexOf(needle, idx)) !== -1) {
          if (seen === matchIndex) {
            n.spliceText(idx, query.length, replacement);
            return;
          }
          seen += 1;
          idx += Math.max(1, needle.length);
        }
      }
    });
  };

  const replaceAll = () => {
    if (disabled || !query) return;
    editor.update(() => {
      const nodes: LexicalNode[] = [];
      collectTextNodes($getRoot(), nodes);
      const needle = caseSensitive ? query : query.toLowerCase();
      for (const n of nodes) {
        if (!$isTextNode(n)) continue;
        const raw = n.getTextContent();
        if (caseSensitive) {
          if (raw.includes(query)) {
            n.setTextContent(raw.split(query).join(replacement));
          }
        } else {
          const hay = raw.toLowerCase();
          if (!hay.includes(needle)) continue;
          let result = '';
          let idx = 0;
          let pos = hay.indexOf(needle, idx);
          while (pos !== -1) {
            result += raw.slice(idx, pos) + replacement;
            idx = pos + query.length;
            pos = hay.indexOf(needle, idx);
          }
          result += raw.slice(idx);
          n.setTextContent(result);
        }
      }
    });
  };

  if (!open) return null;

  return (
    <div className="se-find-bar" role="region" aria-label="Find and replace">
      <div className="se-find-row">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find in note…"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              jumpToMatch(e.shiftKey ? matchIndex - 1 : matchIndex + 1);
            } else if (e.key === 'Escape') {
              onClose();
            }
          }}
        />
        <span className="se-find-count">
          {matchCount === 0 ? '0 / 0' : `${matchIndex + 1} / ${matchCount}`}
        </span>
        <button
          type="button"
          className={`se-tb-btn ${caseSensitive ? 'active' : ''}`}
          onClick={() => setCaseSensitive((v) => !v)}
          title="Case sensitive"
        >
          Aa
        </button>
        <button
          type="button"
          className="se-tb-btn"
          onClick={() => jumpToMatch(matchIndex - 1)}
          title="Previous match"
        >
          <ChevronUp size={15} />
        </button>
        <button
          type="button"
          className="se-tb-btn"
          onClick={() => jumpToMatch(matchIndex + 1)}
          title="Next match"
        >
          <ChevronDown size={15} />
        </button>
        <button type="button" className="se-tb-btn" onClick={onClose} title="Close">
          <X size={15} />
        </button>
      </div>
      {!disabled && (
        <div className="se-find-row">
          <input
            type="text"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            placeholder="Replace with…"
            onKeyDown={(e) => {
              if (e.key === 'Enter') replaceCurrent();
              if (e.key === 'Escape') onClose();
            }}
          />
          <button type="button" className="se-btn-ghost" onClick={replaceCurrent} disabled={matchCount === 0}>
            Replace
          </button>
          <button type="button" className="se-btn-ghost" onClick={replaceAll} disabled={matchCount === 0}>
            All
          </button>
        </div>
      )}
    </div>
  );
}
