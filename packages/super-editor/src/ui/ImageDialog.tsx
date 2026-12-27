import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Image as ImageIcon, Link2, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { insertImage } from '../editor/editorCommands.ts';
import {
  compressImageFile,
  formatBytes,
  type CompressedImageResult,
} from '../editor/imageCompression.ts';
import { sanitizeImageSrc } from '../editor/sanitize.ts';

export function ImageDialog({
  open,
  onClose,
  onStatus,
}: {
  open: boolean;
  onClose: () => void;
  onStatus: (msg: { text: string; tone: 'info' | 'warning' | 'error' } | null) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const [tab, setTab] = useState<'upload' | 'url'>('upload');
  const [url, setUrl] = useState('');
  const [alt, setAlt] = useState('');
  const [caption, setCaption] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [compressed, setCompressed] = useState<CompressedImageResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    setUrl('');
    setAlt('');
    setCaption('');
    setCompressed(null);
    setError(null);
    setCompressing(false);
    onClose();
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const result = await compressImageFile(file);
      setCompressed(result);
      if (!alt) setAlt(file.name.replace(/\.[^.]+$/, ''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setCompressing(false);
    }
  };

  const handleInsert = () => {
    if (tab === 'upload') {
      if (!compressed) return;
      insertImage(editor, {
        src: compressed.dataUrl,
        alt: alt.trim(),
        caption: caption.trim(),
      });
      if (compressed.warning) {
        onStatus({ text: compressed.warning, tone: 'warning' });
      } else {
        onStatus({
          text: `Inserted compressed image (${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.compressedBytes)})`,
          tone: 'info',
        });
        window.setTimeout(() => onStatus(null), 3500);
      }
      resetAndClose();
      return;
    }

    const safeUrl = sanitizeImageSrc(url);
    if (!safeUrl || safeUrl.startsWith('data:')) {
      setError('Enter a valid https:// or http:// image URL.');
      return;
    }
    insertImage(editor, {
      src: safeUrl,
      alt: alt.trim(),
      caption: caption.trim(),
    });
    resetAndClose();
  };

  return (
    <div className="se-modal-backdrop" onClick={resetAndClose}>
      <div className="se-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Insert image">
        <div className="se-modal-header">
          <h3>
            <ImageIcon size={17} /> Insert Image
          </h3>
          <button type="button" className="se-tb-btn" onClick={resetAndClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="se-modal-tabs">
          <button
            type="button"
            className={tab === 'upload' ? 'active' : ''}
            onClick={() => { setTab('upload'); setError(null); }}
          >
            <Upload size={14} /> Upload (Auto-Compressed)
          </button>
          <button
            type="button"
            className={tab === 'url' ? 'active' : ''}
            onClick={() => { setTab('url'); setError(null); }}
          >
            <Link2 size={14} /> External URL
          </button>
        </div>

        {tab === 'upload' ? (
          <div className="se-modal-body">
            <label className="se-dropzone">
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
              />
              <Upload size={22} />
              <span>{compressing ? 'Compressing image…' : 'Choose an image to compress & embed'}</span>
              <small>Resized to max 1280px · WebP/JPEG · Target ≤ 180 KB for fast sync</small>
            </label>

            {compressed && (
              <div className="se-compress-preview">
                <img src={compressed.dataUrl} alt="Preview" />
                <div className="se-compress-meta">
                  <strong>
                    {formatBytes(compressed.originalBytes)} → {formatBytes(compressed.compressedBytes)}
                  </strong>
                  <span>
                    {compressed.width}×{compressed.height} · {compressed.mimeType.replace('image/', '').toUpperCase()}
                  </span>
                  {compressed.warning && <p className="se-warn-text">{compressed.warning}</p>}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="se-modal-body">
            <label className="se-field">
              <span>Image URL</span>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/photo.png"
                autoFocus
              />
            </label>
          </div>
        )}

        <div className="se-modal-body se-modal-meta-fields">
          <label className="se-field">
            <span>Alt text</span>
            <input
              type="text"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              placeholder="Short description"
            />
          </label>
          <label className="se-field">
            <span>Caption (optional)</span>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Displayed under the image"
            />
          </label>
          {error && <p className="se-error-text">{error}</p>}
        </div>

        <div className="se-modal-footer">
          <button type="button" className="se-btn-ghost" onClick={resetAndClose}>
            Cancel
          </button>
          <button
            type="button"
            className="se-btn-primary"
            onClick={handleInsert}
            disabled={tab === 'upload' ? !compressed || compressing : !url.trim()}
          >
            Insert Image
          </button>
        </div>
      </div>
    </div>
  );
}
