const ALLOWED_TAGS = new Set([
  'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S',
  'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI',
  'BLOCKQUOTE', 'PRE', 'CODE', 'HR', 'SPAN', 'DIV',
]);

/**
 * Sanitizes server-returned viewer HTML using a strict tag allowlist and strips
 * all attributes, scripts, styles, and event handlers to prevent XSS.
 */
export function sanitizeViewerHtml(raw: string): string {
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') {
    const withoutDangerous = raw
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    return withoutDangerous.replace(/<\/?([a-zA-Z0-9]+)(?:\s[^>]*)?>/g, (full, tagName: string) => {
      const upper = tagName.toUpperCase();
      if (!ALLOWED_TAGS.has(upper)) return '';
      return full.startsWith('</') ? `</${tagName.toLowerCase()}>` : `<${tagName.toLowerCase()}>`;
    });
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');

  function cleanNode(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
      return null;
    }

    const fragment = document.createDocumentFragment();
    for (const child of Array.from(el.childNodes)) {
      const cleaned = cleanNode(child);
      if (cleaned) fragment.appendChild(cleaned);
    }

    if (!ALLOWED_TAGS.has(tag)) {
      return fragment;
    }

    const safeEl = document.createElement(tag.toLowerCase());
    safeEl.appendChild(fragment);
    return safeEl;
  }

  const container = document.createElement('div');
  for (const child of Array.from(doc.body.childNodes)) {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  }
  return container.innerHTML;
}
