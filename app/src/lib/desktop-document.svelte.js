// @ts-check
// The logbook document in the app (task 2026-12-14-596; docs/architecture.md, section 10): lib/desktop-document.js with this window's
// store, core and main process. Nothing calls it yet: the screens of tasks 597 to 599 do, and they ask `documentOn` first. The
// start of the window must call `desktopDocument().start(...)` before the logbook is loaded.
import { BenthicCore } from 'benthic-core';
import { access, accessEnforced } from './desktop-access.svelte.js';
import { documentMode } from './desktop-access.js';
import { createDesktopDocument, DocumentError } from './desktop-document.js';
import { desktopSample } from './desktop-sample.js';
import { deviceMedia } from './benthic-import.svelte.js';
import { mediaSrc } from './dive-media.svelte.js';
import { desktopSink } from './full-export.js';
import { services } from './profile.svelte.js';

const bridge = () => /** @type {any} */ (globalThis).window?.benthicDesktop ?? null;

/** One operation of the main process. @param {string} op @param {any} [options] */
async function main(op, options) {
  const answer = await bridge().document(op, options);
  if (answer?.ok) return answer.value;
  throw new DocumentError(answer?.code ?? 'FAILED', { reason: answer?.reason, modified: answer?.modified });
}

/** @type {import('./desktop-document.js').DesktopDocument|null} */
let opened = null;

/** The document service of this window. */
export function desktopDocument() {
  if (opened) return opened;
  const { store, box } = services();
  const core = /** @type {any} */ (BenthicCore);
  opened = createDesktopDocument({
    main,
    store,
    box,
    core,
    openFile: desktopSink(bridge()),
    removeFile: (path) => bridge().fs.remove({ path }),
    media: {
      stat: (hash) => core.mediaStat({ hash }),
      async *read(hash, mime) {
        const response = await fetch(mediaSrc({ hash, path: '', mime }));
        if (!response.ok || !response.body) throw new Error('MEDIA_READ');
        const reader = response.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return;
          yield value;
        }
      },
      keep: () => /** @type {import('./benthic-import.js').MediaDeps} */ (deviceMedia()),
    },
    flush: () => core.saveLocal(),
    appVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
  });
  return opened;
}

/**
 * Whether this window's logbook is a document (lib/desktop-access.js `documentMode`, the one gate). Asked once the right is read (`access.ready`).
 * @param {{ account: boolean }} o `account`: the logbook belongs to an account or a repository of before the documents
 */
export async function documentOn({ account }) {
  if (!accessEnforced) return false;
  const { active } = await main('state');
  return documentMode({ enforced: accessEnforced, sample: !!desktopSample, plan: access.plan, account, hasDocument: active });
}
