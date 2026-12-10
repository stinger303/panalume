// Basic HTML from templates, made safe to show. A template is the owner's own, but what
// it prints often isn't (media titles, calendar events, mail subjects, webhook sensors),
// so only plain formatting tags and attributes are kept: no scripts, no event handlers,
// no javascript: links, no CSS that loads things.

const TAGS = new Set(['B', 'I', 'U', 'S', 'EM', 'STRONG', 'MARK', 'SMALL', 'BIG', 'SUP', 'SUB', 'BR', 'HR', 'SPAN', 'DIV', 'P', 'CENTER', 'FONT',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'CODE', 'PRE', 'BLOCKQUOTE',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'CAPTION', 'IMG', 'A']);
// Left out with everything in them (the rest of the unknown tags are left out but their text kept).
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'FRAME', 'FRAMESET', 'OBJECT', 'EMBED', 'APPLET', 'SVG', 'MATH', 'TEMPLATE', 'NOSCRIPT', 'NOEMBED', 'NOFRAMES',
  'XMP', 'TEXTAREA', 'TITLE', 'SELECT', 'OPTION', 'FORM', 'INPUT', 'BUTTON', 'LINK', 'META', 'BASE', 'AUDIO', 'VIDEO', 'SOURCE', 'PORTAL', 'DIALOG']);
const ATTRS = new Set(['style', 'class', 'title', 'alt', 'color', 'size', 'face', 'align', 'valign', 'width', 'height', 'colspan', 'rowspan', 'src', 'href']);
const okUrl = (tag, name, v) => (name === 'href' ? tag === 'A' && /^https?:\/\//i.test(v) : tag === 'IMG' && (/^https?:\/\//i.test(v) || /^ha\/(api|local|media)\//.test(v)));
// No url(), expression(), imports or escapes that could spell them.
const okStyle = (v) => !/url\s*\(|expression|javascript:|@import|behavior|\\|&#/i.test(v);

/** The text of some HTML, read in a document of its own with nothing live in it (an element
 *  of the page's own document would fetch its images and run their onerror on innerHTML). */
export function htmlText(html, doc = document.implementation.createHTMLDocument('')) {
  const d = doc.createElement('div');
  d.innerHTML = html;
  return d.textContent;
}

/** `parse` turns a string into a document without running or loading anything (DOMParser does). */
export function safeHtml(html, parse = (s) => new DOMParser().parseFromString(s, 'text/html')) {
  const body = parse(`<!doctype html><html><head></head><body>${html}</body></html>`).body;
  const clean = (node) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) continue; // text
      if (n.nodeType !== 1) { n.remove(); continue; } // comments and the rest
      if (DROP.has(n.tagName)) { n.remove(); continue; }
      clean(n);
      if (!TAGS.has(n.tagName)) { n.replaceWith(...n.childNodes); continue; }
      for (const a of [...n.attributes]) {
        const name = a.name.toLowerCase(), v = a.value.trim();
        const keep = ATTRS.has(name) && (name === 'src' || name === 'href' ? okUrl(n.tagName, name, v) : name !== 'style' || okStyle(v));
        if (!keep) n.removeAttribute(a.name);
      }
      if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer'); }
    }
  };
  clean(body);
  return body.innerHTML;
}
