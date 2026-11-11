/**
 * Helpers for the rich-text documents editor (DocsManager).
 * Stored document HTML can come from backups, Google Drive or pasted content, so it is
 * always sanitized before it is put into the page (innerHTML) or into the print frame.
 */
import DOMPurify from 'dompurify';

let hooked = false;
function ensureHooks() {
  if (hooked) return;
  hooked = true;
  // Drop inline styles that could load remote resources (tracking / CSS exfiltration).
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    const el = node as Element;
    if (el.hasAttribute && el.hasAttribute('style')) {
      const style = el.getAttribute('style') || '';
      if (/url\s*\(|expression\s*\(|@import|javascript:/i.test(style)) el.removeAttribute('style');
    }
  });
}

export function sanitizeRichHtml(html: string): string {
  ensureHooks();
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true }, // no SVG / MathML
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed', 'link', 'meta', 'base'],
    FORBID_ATTR: ['formaction', 'srcset'],
    ALLOW_DATA_ATTR: false,
  });
}

export function escapeHtml(text: string): string {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

/** @font-face rules already loaded by the app (bundled Vazirmatn), so the print frame can use them offline. */
export function fontFaceCss(): string {
  const out: string[] = [];
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(rules)) {
        if (rule.type === CSSRule.FONT_FACE_RULE) out.push(rule.cssText);
      }
    }
  } catch {
    /* ignore */
  }
  return out.join('\n');
}
