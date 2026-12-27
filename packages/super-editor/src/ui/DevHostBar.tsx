import type { SnBridge, SnBridgeSnapshot } from '@sn-custom/sn-bridge';
import { Code2, Lock, Moon, Smartphone, Sun, Unlock } from 'lucide-react';
import { useState } from 'react';

const PLAIN_SAMPLE = `Plain Text Migration Test\n\nThis note was originally saved in Standard Notes' free Plain Text editor.\nSuper Editor opens it seamlessly without losing a single character!`;

export function DevHostBar({
  bridge,
  snapshot,
  theme,
  onToggleTheme,
  mobilePreview,
  onToggleMobilePreview,
}: {
  bridge: SnBridge;
  snapshot: SnBridgeSnapshot;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  mobilePreview: boolean;
  onToggleMobilePreview: () => void;
}) {
  const [inspectOpen, setInspectOpen] = useState(false);

  if (snapshot.isEmbedded) return null;

  return (
    <div className="se-dev-host">
      <div className="se-dev-host-bar">
        <span className="se-dev-badge">Standalone Dev Host</span>
        <div className="se-dev-actions">
          <button
            type="button"
            className={snapshot.noteId === 'mock-note-1' ? 'active' : ''}
            onClick={() => bridge.updateMockHost({ noteId: 'mock-note-1', text: '' })}
          >
            Starter
          </button>
          <button
            type="button"
            className={snapshot.noteId === 'mock-plain' ? 'active' : ''}
            onClick={() => bridge.updateMockHost({ noteId: 'mock-plain', text: PLAIN_SAMPLE })}
          >
            Plain Text
          </button>
          <button
            type="button"
            className={snapshot.noteId === 'mock-empty' ? 'active' : ''}
            onClick={() => bridge.updateMockHost({ noteId: 'mock-empty', text: '' })}
          >
            Empty
          </button>
          <button
            type="button"
            onClick={() => bridge.updateMockHost({ locked: !snapshot.locked })}
            title="Toggle locked/read-only mode"
          >
            {snapshot.locked ? <Lock size={13} /> : <Unlock size={13} />}
            {snapshot.locked ? 'Locked' : 'Unlocked'}
          </button>
          <button type="button" onClick={onToggleTheme} title="Toggle Standard Notes theme">
            {theme === 'light' ? <Moon size={13} /> : <Sun size={13} />}
            {theme === 'light' ? 'Dark' : 'Light'}
          </button>
          <button
            type="button"
            className={mobilePreview ? 'active' : ''}
            onClick={onToggleMobilePreview}
            title="Toggle mobile viewport width"
          >
            <Smartphone size={13} />
            Mobile
          </button>
          <button
            type="button"
            className={inspectOpen ? 'active' : ''}
            onClick={() => setInspectOpen((v) => !v)}
            title="Inspect serialized snApi payload"
          >
            <Code2 size={13} />
            Inspect
          </button>
        </div>
      </div>

      {inspectOpen && (
        <div className="se-dev-inspector">
          <div>
            <strong>snApi.preview</strong>
            <pre>{snapshot.preview || '(empty)'}</pre>
          </div>
          <div>
            <strong>snApi.text ({snapshot.text.length} chars)</strong>
            <pre>{snapshot.text.slice(0, 1200) || '(empty)'}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
