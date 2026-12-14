// @ts-check
// The logbook document in the app (task 2026-12-14-596; docs/architecture.md, section 10): lib/desktop-document.js with this window's
// store, core and main process. Its screens and the one gate of the start are lib/document-ui.svelte.js, which asks `documentOn` first.
import { BenthicCore } from 'benthic-core';
import { access, accessEnforced } from './desktop-access.svelte.js';
import { documentMode } from './desktop-access.js';
import { createDesktopDocument, DocumentError } from './desktop-document.js';
import { desktopSample } from './desktop-sample.js';
import { deviceMedia } from './benthic-import.svelte.js';
import { desktopSink } from './full-export.js';
import { services } from './profile.svelte.js';
import { fromBase64 } from './secret-box.js';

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
    onTransfer: (listener) => bridge().onDocumentProgress?.(listener) ?? (() => {}),
    openFile: desktopSink(bridge()),
    removeFile: (path) => bridge().fs.remove({ path }),
    media: {
      stat: (hash) => core.mediaStat({ hash }),
      async *read(hash) {
        for (let offset = 0; ; ) {
          const { data } = await bridge().media.call('readChunk', { hash, offset });
          if (!data) return;
          const bytes = fromBase64(data);
          offset += bytes.length;
          yield bytes;
        }
      },
      keep: () => /** @type {import('./benthic-import.js').MediaDeps} */ (deviceMedia()),
    },
    flush: () => core.saveLocal(),
    appVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
  });
  return opened;
}

/** What the main process knows of the document, without reading the app's data. */
export const documentState = () => main('state');

/** Whether this window's logbook is a document (lib/desktop-access.js `documentMode`, the one gate). Asked once the right is read (`access.ready`). */
export async function documentOn() {
  if (!accessEnforced) return false;
  const { active, account } = await main('state');
  return documentMode({ enforced: accessEnforced, sample: !!desktopSample, plan: access.plan, account, hasDocument: active });
}
