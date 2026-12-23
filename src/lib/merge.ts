import { Position } from '@/types';

// Three-way merge of two edited copies of the portfolio.
//
// Each lot has a stable id, so a change is easy to classify against the copy
// both sides last agreed on (`base`):
//   - a lot in `local` but not in `base` was added here       → keep it
//   - a lot in `base` but not in `local` was removed here     → remove it
//   - a lot in both whose fields differ was edited here       → keep ours
// Everything else comes from `remote`. So an add on the phone and a sale on
// the laptop, made while the two were out of touch, both survive.

function same(a: Position, b: Position): boolean {
  return (
    a.symbol === b.symbol &&
    a.name === b.name &&
    a.shares === b.shares &&
    a.buyPrice === b.buyPrice &&
    a.buyDate === b.buyDate
  );
}

export function mergePositions(base: Position[], local: Position[], remote: Position[]): Position[] {
  const B = new Map(base.map((p) => [p.id, p]));
  const L = new Map(local.map((p) => [p.id, p]));
  const out = new Map(remote.map((p) => [p.id, p]));

  for (const [id, mine] of L) {
    const before = B.get(id);
    if (!before || !same(mine, before)) out.set(id, mine);
  }
  for (const id of B.keys()) {
    if (!L.has(id)) out.delete(id);
  }
  return [...out.values()];
}

/** Same lots with the same fields, regardless of order. */
export function samePositions(a: Position[], b: Position[]): boolean {
  if (a.length !== b.length) return false;
  const m = new Map(a.map((p) => [p.id, p]));
  return b.every((p) => {
    const q = m.get(p.id);
    return !!q && same(p, q);
  });
}

/** Pull a positions array out of a synced document, ignoring anything malformed. */
export function positionsFrom(data: Record<string, unknown> | null | undefined): Position[] {
  const raw = data?.positions;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (p): p is Position =>
      !!p &&
      typeof p === 'object' &&
      typeof (p as Position).id === 'string' &&
      typeof (p as Position).symbol === 'string' &&
      typeof (p as Position).shares === 'number' &&
      typeof (p as Position).buyPrice === 'number' &&
      typeof (p as Position).buyDate === 'string',
  );
}
