// Counting for the test files.
export function count(name) { let bad = 0, n = 0; return { ok(what, pass, more = '') { n++; if (!pass) { bad++; console.log(`  FAILED  ${what} ${more}`); } }, part: (t) => console.log(t), end() { console.log(bad ? `${bad} of ${n} checks failed (${name})` : `All ${n} checks passed (${name})`); process.exit(bad ? 1 : 0); } }; }
/** The same battles every time; SEED=2 npm test flies others. */
export function same() { Math.random = ((a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(Number(process.env.SEED ?? 1)); }
