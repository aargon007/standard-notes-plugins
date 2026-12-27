import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_HIGH, PASTE_COMMAND, type PasteCommandType } from 'lexical';
import { useEffect } from 'react';
import { insertImage } from '../editorCommands.ts';
import { compressImageFile, formatBytes } from '../imageCompression.ts';

export function ImagePasteDropPlugin({
  onStatus,
}: {
  onStatus: (message: { text: string; tone: 'info' | 'warning' | 'error' } | null) => void;
}) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const handleImageFile = async (file: File) => {
      if (!editor.isEditable()) return;
      onStatus({ text: `Compressing ${file.name || 'image'}…`, tone: 'info' });
      try {
        const result = await compressImageFile(file);
        insertImage(editor, {
          src: result.dataUrl,
          alt: file.name || 'Pasted image',
        });
        if (result.warning) {
          onStatus({ text: result.warning, tone: 'warning' });
        } else {
          onStatus({
            text: `Inserted compressed image (${formatBytes(result.originalBytes)} → ${formatBytes(result.compressedBytes)})`,
            tone: 'info',
          });
          window.setTimeout(() => onStatus(null), 3500);
        }
      } catch (err) {
        onStatus({
          text: err instanceof Error ? err.message : 'Failed to compress image.',
          tone: 'error',
        });
      }
    };

    const unregisterPaste = editor.registerCommand(
      PASTE_COMMAND,
      (event: PasteCommandType) => {
        if (!('clipboardData' in event) || !event.clipboardData) return false;
        const items = event.clipboardData.items;
        if (!items) return false;
        for (const item of items) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              event.preventDefault();
              void handleImageFile(file);
              return true;
            }
          }
        }
        return false;
      },
      COMMAND_PRIORITY_HIGH,
    );

    const onDrop = (event: DragEvent) => {
      if (!editor.isEditable()) return;
      const files = event.dataTransfer?.files;
      if (!files || files.length === 0) return;
      const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
      if (imageFile) {
        event.preventDefault();
        void handleImageFile(imageFile);
      }
    };

    const onDragOver = (event: DragEvent) => {
      if (!editor.isEditable()) return;
      if (event.dataTransfer?.types.includes('Files')) {
        event.preventDefault();
      }
    };

    const unregisterRoot = editor.registerRootListener((root, prevRoot) => {
      if (prevRoot) {
        prevRoot.removeEventListener('drop', onDrop);
        prevRoot.removeEventListener('dragover', onDragOver);
      }
      if (root) {
        root.addEventListener('drop', onDrop);
        root.addEventListener('dragover', onDragOver);
      }
    });

    return () => {
      unregisterPaste();
      unregisterRoot();
    };
  }, [editor, onStatus]);

  return null;
}
