import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_LOW,
  INSERT_PARAGRAPH_COMMAND,
  KEY_ARROW_DOWN_COMMAND,
  KEY_BACKSPACE_COMMAND,
} from 'lexical';
import { useEffect } from 'react';
import {
  $isCollapsibleContainerNode,
  $isCollapsibleContentNode,
  $isCollapsibleTitleNode,
} from '../nodes/CollapsibleNodes.ts';

export function CollapsiblePlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return mergeRegister(
      // Pressing Enter inside a collapsible title moves into its content (and opens it).
      editor.registerCommand(
        INSERT_PARAGRAPH_COMMAND,
        () => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
            return false;
          }
          const node = selection.anchor.getNode();
          const title = $isCollapsibleTitleNode(node)
            ? node
            : $isCollapsibleTitleNode(node.getParent())
              ? node.getParent()
              : null;
          if (!title) return false;

          const container = title.getParent();
          if (!$isCollapsibleContainerNode(container)) return false;

          container.setOpen(true);
          const content = container.getLastChild();
          if ($isCollapsibleContentNode(content)) {
            const firstChild = content.getFirstChild();
            if (firstChild) {
              firstChild.selectStart();
            } else {
              const p = $createParagraphNode();
              content.append(p);
              p.selectStart();
            }
          }
          return true;
        },
        COMMAND_PRIORITY_LOW,
      ),
      // Pressing ArrowDown on a closed collapsible title escapes below it.
      editor.registerCommand(
        KEY_ARROW_DOWN_COMMAND,
        () => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
            return false;
          }
          const node = selection.anchor.getNode();
          const title = $isCollapsibleTitleNode(node)
            ? node
            : $isCollapsibleTitleNode(node.getParent())
              ? node.getParent()
              : null;
          if (!title) return false;
          const container = title.getParent();
          if ($isCollapsibleContainerNode(container) && !container.getOpen()) {
            const next = container.getNextSibling();
            if (next) {
              next.selectStart();
              return true;
            }
            const p = $createParagraphNode();
            container.insertAfter(p);
            p.selectStart();
            return true;
          }
          return false;
        },
        COMMAND_PRIORITY_LOW,
      ),
      // Pressing Backspace at start of an empty collapsible title removes the empty container cleanly.
      editor.registerCommand(
        KEY_BACKSPACE_COMMAND,
        () => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
            return false;
          }
          if (selection.anchor.offset !== 0) return false;
          const node = selection.anchor.getNode();
          const title = $isCollapsibleTitleNode(node)
            ? node
            : $isCollapsibleTitleNode(node.getParent())
              ? node.getParent()
              : null;
          if (!title) return false;
          const container = title.getParent();
          if (!$isCollapsibleContainerNode(container)) return false;

          if (title.getTextContent().trim() === '') {
            const content = container.getLastChild();
            const isContentEmpty =
              !$isCollapsibleContentNode(content) || content.getTextContent().trim() === '';
            if (isContentEmpty) {
              const p = $createParagraphNode();
              container.replace(p);
              p.selectStart();
              return true;
            }
          }
          return false;
        },
        COMMAND_PRIORITY_LOW,
      ),
    );
  }, [editor]);

  return null;
}
