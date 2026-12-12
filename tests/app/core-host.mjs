// A real core for the tests that need Subsurface's own export and import: the desktop helper (benthic-host), one JSON
// object per line over stdio (desktop/bridge.cjs). `findHost()` is null when no helper is built (set BENTHIC_HOST, or
// build the desktop core: desktop/README.md); the tests then skip.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const exe = process.platform === 'win32' ? '.exe' : '';

/** @returns {string|null} */
export function findHost() {
  return [process.env.BENTHIC_HOST, path.join(root, 'build/desktop/stage/bin', `benthic-host${exe}`), path.join(root, 'build/desktop/win-x64/bin', `benthic-host${exe}`), path.join(root, 'build/desktop/benthic-host'), `F:/projets/benthic/build/desktop/win-x64/bin/benthic-host${exe}`]
    .filter(Boolean)
    .find((p) => existsSync(/** @type {string} */ (p))) ?? null;
}

/** The pinned Subsurface's XSLT files, which the core reads for UDDF. */
export const XSLT_DIR = [path.join(root, 'third_party/subsurface/xslt'), 'F:/projets/benthic/third_party/subsurface/xslt'].find((p) => existsSync(path.join(p, 'uddf.xslt'))) ?? null;
export const SAMPLE = path.join(root, 'core/sample/SampleLogbook.ssrf');

/**
 * A core with its own home folder.
 * @param {string} hostPath @param {string} home
 */
export async function startCore(hostPath, home) {
  mkdirSync(home, { recursive: true });
  const host = spawn(hostPath, [], { stdio: ['pipe', 'pipe', 'ignore'] });
  const pending = new Map();
  let next = 1;
  createInterface({ input: host.stdout }).on('line', (line) => {
    try {
      const m = JSON.parse(line);
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error !== undefined) p.reject(new Error(m.error));
      else p.resolve(m.result);
    } catch {}
  });
  /** @param {string} method @param {any} [args] @returns {Promise<any>} */
  const call = (method, args = {}) => new Promise((resolve, reject) => {
    const id = next++;
    pending.set(id, { resolve, reject });
    host.stdin.write(`${JSON.stringify({ id, method, args })}\n`);
  });
  await call('init', { home });
  if (XSLT_DIR) await call('setXsltDir', { dir: XSLT_DIR });
  return { call, home, close: () => host.kill() };
}
