// F06: HTML in "Template lines" output keeps its formatting but can't run anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { safeHtml } from '../src/lib/sanitize.js';

const clean = (s) => safeHtml(s, (h) => new DOMParser().parseFromString(h, 'text/html'));

test('formatting is kept', () => {
  assert.equal(clean('<b>Hot</b> <span style="color:red">22°</span><br><font color="#f80">x</font>'), '<b>Hot</b> <span style="color:red">22°</span><br><font color="#f80">x</font>');
  assert.equal(clean('<img src="https://x.example/a.png" alt="a">'), '<img src="https://x.example/a.png" alt="a">');
  assert.equal(clean('<table><tbody><tr><td colspan="2">1</td></tr></tbody></table>'), '<table><tbody><tr><td colspan="2">1</td></tr></tbody></table>');
});

test('scripts, handlers, bad links and CSS loads are removed', () => {
  const evil = [
    '<img src=x onerror="alert(1)">',
    '<img src="javascript:alert(1)">',
    '<script>alert(1)</script>',
    '<a href="javascript:alert(1)">x</a>',
    '<div onclick="alert(1)">x</div>',
    '<svg><script>alert(1)</script></svg>',
    '<iframe src="https://evil.example"></iframe>',
    '<span style="background:url(https://evil.example/t)">x</span>',
    '<span style="background:u\\72l(https://evil.example/t)">x</span>',
    '<details open ontoggle="alert(1)">x</details>',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
    '<form action="https://evil.example"><button>x</button></form>',
  ];
  for (const s of evil) {
    const out = clean(s);
    assert.doesNotMatch(out, /on[a-z]+=|javascript:|<script|<iframe|<svg|<math|<style|<form|url\(|\\72/i, `${s} → ${out}`);
  }
  const a = clean('<a href="https://ok.example">ok</a>');
  for (const part of ['href="https://ok.example"', 'target="_blank"', 'rel="noopener noreferrer"', '>ok</a>']) assert.ok(a.includes(part), a);
  assert.equal(clean('<blink>text</blink> kept'), 'text kept');
});
