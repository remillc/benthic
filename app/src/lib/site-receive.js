// @ts-check
// A site received by QR code (task 2026-12-08-555, lib/qr-transfer.js kind "s"): added to the sites, or, when the
// logbook already has it (the same site, or a placeholder of it), merged as a shared sites file is (lib/shared-file.js):
// the diver's own site is never overwritten. No screen here: lib/qr-receive.svelte.js gives the core's calls.
import { applySitesMerge, planSitesMerge } from './shared-file.js';
import { readTransferSites } from './site-files.js';
import { isUddfSitesOnly, readUddfSites } from './site-uddf.js';

/**
 * The logbook's site that is this one: the same uuid, else the same name and position.
 * @param {import('./shared-file.js').SharedSite} site
 * @param {{ uuid: number, name: string, hasLocation: boolean, latUdeg: number, lonUdeg: number }[]} list
 */
export function sameSite(site, list) {
  return (
    list.find((e) => e.uuid === site.uuid) ??
    list.find((e) => e.name === site.name && e.hasLocation === site.hasLocation && (!e.hasLocation || (e.latUdeg === site.latUdeg && e.lonUdeg === site.lonUdeg))) ??
    null
  );
}

/**
 * Adds or merges the received site.
 * @param {string} xml the transfer's text
 * @param {{ listSites: () => Promise<any[]>, siteChange: (options: any) => Promise<any> }} deps
 * @returns {Promise<{ status: 'added'|'completed'|'present', uuid: number, name: string }|null>} null when the codes hold no site
 */
export async function receiveSite(xml, deps) {
  const site = readTransferSites(xml)[0];
  if (!site) return null;
  const plan = planSitesMerge([site], await deps.listSites());
  const status = plan.add.length ? 'added' : plan.complete.length ? 'completed' : 'present';
  if (status !== 'present') await applySitesMerge(plan, deps.siteChange);
  const found = sameSite(site, await deps.listSites());
  return { status, uuid: found?.uuid ?? 0, name: site.name };
}

/** The largest UDDF file read as a file of sites (a site's own file is a few kilobytes). */
export const MAX_SITES_UDDF = 1024 * 1024;

/**
 * « Importer un fichier » with a UDDF file of sites and no dive (« Partager le site », « Fichier », UDDF): the core would
 * add nothing from it, so its sites are merged here as a shared sites file is. Null when the file is not such a file
 * (the core imports it as before).
 * @param {{ name: string, size: number, text: () => Promise<string> }} file
 * @param {{ listSites: () => Promise<any[]>, siteChange: (options: any) => Promise<any> }} deps
 * @returns {Promise<{ added: number, completed: number, present: number }|null>}
 */
export async function importSitesUddf(file, deps) {
  if (!/\.uddf$/i.test(file.name) || file.size > MAX_SITES_UDDF) return null;
  const text = await file.text();
  if (!isUddfSitesOnly(text)) return null;
  const plan = planSitesMerge(readUddfSites(text), await deps.listSites());
  const done = plan.add.length || plan.complete.length ? await applySitesMerge(plan, deps.siteChange) : { added: 0, completed: 0 };
  return { ...done, present: plan.present };
}
