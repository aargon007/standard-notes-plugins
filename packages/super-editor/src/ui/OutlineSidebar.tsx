import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isHeadingNode } from '@lexical/rich-text';
import { $getRoot, type NodeKey } from 'lexical';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface HeadingItem {
  key: NodeKey;
  tag: 'h1' | 'h2' | 'h3';
  text: string;
}

export function OutlineSidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [headings, setHeadings] = useState<HeadingItem[]>([]);

  useEffect(() => {
    const collect = () => {
      editor.getEditorState().read(() => {
        const items: HeadingItem[] = [];
        for (const child of $getRoot().getChildren()) {
          if ($isHeadingNode(child)) {
            const tag = child.getTag();
            if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
              const text = child.getTextContent().trim();
              if (text) {
                items.push({ key: child.getKey(), tag, text });
              }
            }
          }
        }
        setHeadings(items);
      });
    };

    collect();
    return editor.registerUpdateListener(() => {
      collect();
    });
  }, [editor]);

  if (!open) return null;

  const jumpToHeading = (key: NodeKey) => {
    const el = editor.getElementByKey(key);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('se-heading-flash');
    void el.offsetWidth;
    el.classList.add('se-heading-flash');
    window.setTimeout(() => el.classList.remove('se-heading-flash'), 900);
  };

  return (
    <aside className="se-outline" aria-label="Document outline">
      <div className="se-outline-header">
        <span>Outline</span>
        <button type="button" className="se-tb-btn" onClick={onClose} title="Close outline">
          <X size={14} />
        </button>
      </div>
      {headings.length === 0 ? (
        <p className="se-outline-empty">Add H1–H3 headings to build a live table of contents.</p>
      ) : (
        <nav className="se-outline-list">
          {headings.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`se-outline-item se-outline-${item.tag}`}
              onClick={() => jumpToHeading(item.key)}
              title={item.text}
            >
              {item.text}
            </button>
          ))}
        </nav>
      )}
    </aside>
  );
}
