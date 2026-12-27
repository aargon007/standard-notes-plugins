const ALLOWED_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const ALLOWED_IMAGE_DATA_URL = /^data:image\/(?:webp|jpeg|jpg|png|gif);base64,[a-zA-Z0-9+/=]+$/;

export function sanitizeLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (ALLOWED_LINK_PROTOCOLS.has(parsed.protocol)) {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

export function isSafeLinkUrl(raw: string): boolean {
  return sanitizeLinkUrl(raw) !== null;
}

export function normalizePromptLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) return trimmed;
  // Reject explicit non-http/mailto schemes (e.g. javascript:, data:, vbscript:)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return sanitizeLinkUrl(trimmed);
  }
  return sanitizeLinkUrl(`https://${trimmed}`);
}

export function sanitizeImageSrc(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (ALLOWED_IMAGE_DATA_URL.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

export function deriveLinkMeta(rawUrl: string): { domain: string; title: string } {
  const safe = sanitizeLinkUrl(rawUrl);
  if (!safe || safe.startsWith('#')) {
    return { domain: 'anchor', title: rawUrl.trim() || 'Section link' };
  }
  if (safe.startsWith('mailto:')) {
    const addr = safe.slice('mailto:'.length);
    return { domain: 'email', title: addr };
  }
  try {
    const parsed = new URL(safe);
    const domain = parsed.hostname.replace(/^www\./i, '');
    const pathParts = parsed.pathname.split('/').filter(Boolean);
    if (pathParts.length === 0) {
      return { domain, title: domain };
    }
    const last = decodeURIComponent(pathParts[pathParts.length - 1])
      .replace(/\.html?$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    const title =
      pathParts.length >= 2 && domain === 'github.com'
        ? `${pathParts[0]}/${pathParts[1]}`
        : last
          ? last.charAt(0).toUpperCase() + last.slice(1)
          : domain;
    return { domain, title };
  } catch {
    return { domain: 'link', title: safe };
  }
}
