// Small helpers for building the menus.
const NS = 'http://www.w3.org/2000/svg';
const put = (el, k, v) => {
  if (v == null || v === false) return; if (k === 'class') el.setAttribute('class', v); else if (k === 'style') el.style.cssText = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else if (v === true) el.setAttribute(k, ''); else el.setAttribute(k, v);
};
const whole = (t) => String(t).replace(/([A-Za-z])-(?=\d)/g, '$1-\u2060'); // F-35B, MiG-29: no line break at the hyphen
const fill = (el, kids) => { for (const c of kids.flat(9)) if (c != null && c !== false && c !== '') el.append(c.nodeType ? c : document.createTextNode(whole(c))); return el; };

/** h('button', {class, onclick, …}, children) */
export const h = (tag, props, ...kids) => { const el = document.createElement(tag); if (tag === 'button') el.type = 'button'; if (props) for (const k in props) put(el, k, props[k]); return fill(el, kids); };
export const s = (tag, props, ...kids) => { const el = document.createElementNS(NS, tag); if (props) for (const k in props) put(el, k, props[k]); return fill(el, kids); };
export const $ = (id) => document.getElementById(id);

/** Replaces what is inside el, keeping keyboard focus and scroll positions where they were. */
export function show(el, ...kids) {
  const f = document.activeElement, id = f && el.contains(f) ? f.id : '', keep = [...el.querySelectorAll('[data-keep]')].map((e) => [e.dataset.keep, e.scrollTop, e.scrollLeft]); el.replaceChildren(); fill(el, kids);
  for (const [k, t, l] of keep) { const e = el.querySelector(`[data-keep="${k}"]`); if (e) { e.scrollTop = t; e.scrollLeft = l; } } if (id) $(id)?.focus({ preventScroll: true }); return el;
}
export const num = (n) => Math.round(n).toLocaleString('en-GB').replace(/,/g, '\u202f');
export const time = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** A row of choices that behaves like radio buttons. */
export function choice({ id, label, items, value, set, cls = 'seg' }) {
  const pick = (v) => { if (v !== value) set(v); }, on = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const ok = items.filter((i) => !i.off), at = ok.findIndex((i) => i.v === value), n = ok[((at < 0 ? (d > 0 ? -1 : 0) : at) + d + ok.length) % ok.length]; pick(n.v); $(`${id}-${n.v}`)?.focus(); };
  const first = items.some((i) => i.v === value) ? undefined : items.find((i) => !i.off)?.v; return h('div', { class: cls, role: 'radiogroup', 'aria-label': label, onkeydown: on }, items.map((i) => h('button', { id: `${id}-${i.v}`, role: 'radio', 'aria-checked': String(i.v === value), tabindex: i.v === value || i.v === first ? 0 : -1, disabled: i.off, title: i.title, onclick: () => pick(i.v) }, i.body ?? i.t)));
}
