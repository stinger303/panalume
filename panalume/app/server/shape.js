// Whether something is a Panalume dashboard, in the shape the app needs to open it
// (views, cards and layouts). Plain JavaScript with no imports, used by the server
// before it saves one and by the page before it imports a file.
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** '' when it's a dashboard, else what's wrong with it. */
export function dashboardProblem(cfg) {
  if (!obj(cfg)) return 'it isn\'t a dashboard';
  if (!Array.isArray(cfg.views) || !cfg.views.every((v) => obj(v) && typeof v.id === 'string')) return 'it has no list of views';
  if (!obj(cfg.cards) || !Object.values(cfg.cards).every(obj)) return 'it has no cards';
  if (!obj(cfg.layouts) || !['tablet', 'phone', 'desktop'].every((d) => cfg.layouts[d] == null || (obj(cfg.layouts[d]) && obj(cfg.layouts[d].zones)))) return 'it has no layouts';
  return '';
}
