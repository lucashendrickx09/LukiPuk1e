/* eslint-disable no-console */
// Writes public/data/portfolio.enc.json from a plaintext holdings file.
//
//   PORTFOLIO_PASSWORD='XXXX-XXXX-XXXX-XXXX' \
//     npm run portfolio:encrypt -- /path/to/holdings.json
//
// The plaintext file must stay OUT of the repo — only the encrypted output is
// committed. Its shape:
//
//   { "updated": "2026-01-15",
//     "positions": [{ "id": "gh-ACME", "symbol": "ACME", "name": "Acme Corp",
//                     "shares": 10, "buyPrice": 50, "buyDate": "2026-01-15",
//                     "sector": "Industrials", "capSize": "Mid" }] }
//
// Keep each holding's `id` stable between updates (gh-<SYMBOL>). Devices merge
// a new file against the last one they saw by id, so a stable id is what lets
// "TSM went from 12 to 10 shares" land as an edit rather than a remove + add.

import * as fs from 'fs';
import * as path from 'path';
import { decryptJson, encryptJson } from '../../src/lib/vault';

async function main() {
  const input = process.argv[2];
  const password = process.env.PORTFOLIO_PASSWORD ?? '';
  if (!input) throw new Error('Pass the plaintext holdings JSON path as the first argument.');
  if (password.trim().length < 12) throw new Error('Set PORTFOLIO_PASSWORD (at least 12 characters).');

  const resolved = path.resolve(input);
  const repo = path.resolve(process.cwd());
  if (resolved.startsWith(repo + path.sep)) {
    throw new Error('Refusing to read plaintext holdings from inside the repo — keep that file outside it.');
  }

  const doc = JSON.parse(fs.readFileSync(resolved, 'utf8')) as { updated?: string; positions?: unknown[] };
  if (!Array.isArray(doc.positions) || doc.positions.length === 0) throw new Error('No positions in input.');
  const ids = new Set<string>();
  for (const p of doc.positions as { id?: string; symbol?: string; shares?: number; buyPrice?: number }[]) {
    if (!p.id || !p.symbol || !(Number(p.shares) > 0) || !(Number(p.buyPrice) >= 0)) {
      throw new Error(`Bad position: ${JSON.stringify(p)}`);
    }
    if (ids.has(p.id)) throw new Error(`Duplicate id ${p.id}`);
    ids.add(p.id);
  }

  const payload = { schema: 1, updated: doc.updated ?? new Date().toISOString().slice(0, 10), positions: doc.positions };
  const file = await encryptJson(payload, password);

  // Prove the file opens before writing it.
  const check = await decryptJson<typeof payload>(file, password);
  if (JSON.stringify(check) !== JSON.stringify(payload)) throw new Error('Round-trip check failed.');

  const out = path.join(repo, 'public', 'data', 'portfolio.enc.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(file, null, 1) + '\n');
  console.log(`wrote ${path.relative(repo, out)}: ${doc.positions.length} holdings, updated ${payload.updated}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
