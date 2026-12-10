// For tpl-subs.test.js: something on "screen" showing a template, which can be changed or removed.
import { renderTemplate } from '../../src/lib/ha.svelte.js';

export function show(tpl) {
  const st = $state({ tpl });
  const stop = $effect.root(() => {
    $effect(() => {
      if (st.tpl) renderTemplate(st.tpl);
    });
  });
  return { set: (v) => (st.tpl = v), stop };
}
