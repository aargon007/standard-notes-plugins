import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import type { SnBridge, SnBridgeSnapshot } from '@sn-custom/sn-bridge';
import { CLEAR_HISTORY_COMMAND } from 'lexical';
import { useEffect, useRef } from 'react';
import { $buildStarterNote, $populateFromPlainText } from '../editorCommands.ts';
import {
  extractPreviewFromLexicalJson,
  parseIncomingNote,
  serializeToEnvelope,
} from '../serialization.ts';

export function StandardNotesSyncPlugin({
  bridge,
  snapshot,
  onStatsChange,
}: {
  bridge: SnBridge;
  snapshot: SnBridgeSnapshot;
  onStatsChange: (stats: { words: number; chars: number; bytes: number }) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const applyingRemoteRef = useRef(false);
  const lastSerializedRef = useRef<string | null>(null);
  const lastNoteIdRef = useRef<string | null>(null);

  // Sync editability with Standard Notes "locked" flag
  useEffect(() => {
    editor.setEditable(!snapshot.locked);
  }, [editor, snapshot.locked]);

  // Apply incoming note content from Standard Notes (or mock host)
  useEffect(() => {
    const noteChanged = lastNoteIdRef.current !== snapshot.noteId;
    const textChanged = snapshot.text !== lastSerializedRef.current;
    if (!noteChanged && !textChanged) {
      return;
    }

    lastNoteIdRef.current = snapshot.noteId;
    lastSerializedRef.current = snapshot.text;
    applyingRemoteRef.current = true;

    try {
      const parsed = parseIncomingNote(snapshot.text);
      if (parsed.kind === 'envelope') {
        const nextState = editor.parseEditorState(
          JSON.stringify(parsed.envelope.lexicalState),
        );
        editor.setEditorState(nextState, { tag: 'remote-sync' });
      } else if (parsed.kind === 'raw-lexical') {
        const nextState = editor.parseEditorState(JSON.stringify(parsed.lexicalState));
        editor.setEditorState(nextState, { tag: 'remote-sync' });
      } else if (parsed.kind === 'plain-text') {
        editor.update(
          () => {
            $populateFromPlainText(parsed.text);
          },
          { discrete: true, tag: ['history-merge', 'remote-sync'] },
        );
      } else if (!snapshot.isEmbedded && snapshot.noteId === 'mock-note-1') {
        // Nice starter sample note when running standalone in dev browser
        editor.update(
          () => {
            $buildStarterNote();
          },
          { discrete: true, tag: ['history-merge', 'remote-sync'] },
        );
      } else {
        editor.update(
          () => {
            $populateFromPlainText('');
          },
          { discrete: true, tag: ['history-merge', 'remote-sync'] },
        );
      }

      if (noteChanged) {
        editor.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined);
      }

      editor.getEditorState().read(() => {
        const text = editor.getRootElement()?.textContent ?? '';
        const trimmed = text.trim();
        const words = trimmed ? trimmed.split(/\s+/).length : 0;
        onStatsChange({
          words,
          chars: text.length,
          bytes: new Blob([snapshot.text]).size,
        });
      });
    } catch (error) {
      console.error('Failed to parse incoming note state, loading as plain text:', error);
      editor.update(
        () => {
          $populateFromPlainText(snapshot.text);
        },
        { discrete: true, tag: ['history-merge', 'remote-sync'] },
      );
    } finally {
      applyingRemoteRef.current = false;
    }
  }, [editor, snapshot.isEmbedded, snapshot.noteId, snapshot.text, onStatsChange]);

  // Push local edits back to Standard Notes
  useEffect(() => {
    return editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves, tags }) => {
      if (applyingRemoteRef.current || tags.has('remote-sync')) return;
      if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;

      const json = editorState.toJSON() as unknown as Record<string, unknown>;
      const serialized = serializeToEnvelope(json);
      if (serialized === lastSerializedRef.current) return;

      const preview = extractPreviewFromLexicalJson(json, 160);
      lastSerializedRef.current = serialized;
      bridge.setText(serialized, preview);

      editorState.read(() => {
        const rawText = editor.getRootElement()?.innerText ?? '';
        const trimmed = rawText.trim();
        const words = trimmed ? trimmed.split(/\s+/).length : 0;
        onStatsChange({
          words,
          chars: rawText.length,
          bytes: new Blob([serialized]).size,
        });
      });
    });
  }, [bridge, editor, onStatsChange]);

  return null;
}
