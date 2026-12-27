import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $findMatchingParent, mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_LOW,
  INSERT_PARAGRAPH_COMMAND,
  KEY_ARROW_DOWN_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_ENTER_COMMAND,
  type LexicalNode,
} from 'lexical';
import { useEffect } from 'react';
import { $isCalloutNode } from '../nodes/CalloutNode.ts';
import {
  $isCollapsibleContainerNode,
  $isCollapsibleContentNode,
  $isCollapsibleTitleNode,
} from '../nodes/CollapsibleNodes.ts';

function $exitBlockBelow(block: LexicalNode): void {
  const next = block.getNextSibling();
  if (next) {
    next.selectStart();
    return;
  }
  const p = $createParagraphNode();
  block.insertAfter(p);
  p.selectStart();
}

export function CollapsiblePlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return mergeRegister(
      // Cmd/Ctrl+Enter inside any toggle or callout immediately jumps out below it.
      editor.registerCommand(
        KEY_ENTER_COMMAND,
        (event: KeyboardEvent | null) => {
          if (!event || (!event.metaKey && !event.ctrlKey)) return false;
          const selection = $getSelection();
          if (!$isRangeSelection(selection)) return false;
          const anchor = selection.anchor.getNode();
          const container = $findMatchingParent(
            anchor,
            (n) => $isCollapsibleContainerNode(n) || $isCalloutNode(n),
          );
          if (!container) return false;
          event.preventDefault();
          $exitBlockBelow(container);
          return true;
        },
        COMMAND_PRIORITY_LOW,
      ),
      // Pressing Enter:
      // - inside a collapsible title → moves into its content (and opens it).
      // - on an empty trailing line inside collapsible content or callout → exits out below it.
      editor.registerCommand(
        INSERT_PARAGRAPH_COMMAND,
        () => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
            return false;
          }
          const node = selection.anchor.getNode();

          // 1) Inside collapsible title
          const title = $isCollapsibleTitleNode(node)
            ? node
            : $isCollapsibleTitleNode(node.getParent())
              ? node.getParent()
              : null;
          if (title) {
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
          }

          // 2) On empty last line inside collapsible content or callout → exit below
          const wrapper = $findMatchingParent(
            node,
            (n) => $isCollapsibleContentNode(n) || $isCalloutNode(n),
          );
          if (!wrapper) return false;

          const topInWrapper =
            node.getParent() === wrapper ? node : node.getParent();
          if (
            topInWrapper &&
            topInWrapper.getParent() === wrapper &&
            topInWrapper.getType() === 'paragraph' &&
            topInWrapper.getTextContent().trim() === '' &&
            topInWrapper.getNextSibling() === null
          ) {
            const outerBlock = $isCollapsibleContentNode(wrapper)
              ? wrapper.getParent()
              : wrapper;
            if (outerBlock) {
              // Keep at least one empty paragraph inside wrapper if it has multiple children
              if (wrapper.getChildrenSize() > 1) {
                topInWrapper.remove();
              }
              $exitBlockBelow(outerBlock);
              return true;
            }
          }

          return false;
        },
        COMMAND_PRIORITY_LOW,
      ),
      // Pressing ArrowDown:
      // - on a closed collapsible title → escapes below it.
      // - on the last block inside collapsible content or callout (at end of text) → escapes below it.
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
          if (title) {
            const container = title.getParent();
            if ($isCollapsibleContainerNode(container) && !container.getOpen()) {
              $exitBlockBelow(container);
              return true;
            }
            return false;
          }

          const wrapper = $findMatchingParent(
            node,
            (n) => $isCollapsibleContentNode(n) || $isCalloutNode(n),
          );
          if (!wrapper) return false;

          const blockInWrapper =
            node.getParent() === wrapper ? node : node.getParent();
          if (
            blockInWrapper &&
            blockInWrapper.getParent() === wrapper &&
            blockInWrapper.getNextSibling() === null
          ) {
            const isAtEnd =
              selection.anchor.offset >= node.getTextContentSize() &&
              node.getNextSibling() === null;
            if (isAtEnd) {
              const outerBlock = $isCollapsibleContentNode(wrapper)
                ? wrapper.getParent()
                : wrapper;
              if (outerBlock) {
                $exitBlockBelow(outerBlock);
                return true;
              }
            }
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
