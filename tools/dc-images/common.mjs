// Shared helpers for the dive computer image tools.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const repo = path.resolve(here, '..', '..');
export const dataDir = path.join(repo, 'data', 'dive-computer-images');
export const originalsDir = process.env.DC_ORIGINALS || 'F:/projets/dc-images-originals';

export function slugify(s) {
  return s.replace(/\+/g, ' plus ').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function readRows() {
  const text = fs.readFileSync(path.join(here, 'images-retenues.tsv'), 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = lines.shift().split('\t');
  const seen = new Set();
  return lines.map((l) => {
    const c = l.split('\t');
    const o = Object.fromEntries(head.map((h, i) => [h.trim(), (c[i] || '').trim()]));
    o.slug = o.slug || slugify(`${o.vendor}-${o.product}`); // the optional slug column wins
    return o;
  }).filter((o) => { // the selection repeats a few models: keep the first row
    const k = `${o.vendor}|${o.product}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// The brand logos of logos.tsv (task 2026-12-17-617): a tile of the compatibility page shows its brand's logo when the
// model's picture is missing or does not load. Slug `logo-<vendor>`; a row without an address has no logo.
export function readLogos() {
  const text = fs.readFileSync(path.join(here, 'logos.tsv'), 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = lines.shift().split('\t');
  return lines
    .map((l) => {
      const c = l.split('\t');
      const o = Object.fromEntries(head.map((h, i) => [h.trim(), (c[i] || '').trim()]));
      return { ...o, image_url: o.logo_url, slug: slugify(`logo-${o.vendor}`) };
    })
    .filter((o) => o.image_url);
}

// The pictures and logos set aside after review (task 2026-12-17-617): { slug: why }. Neither downloaded nor built: the
// tile shows the brand's logo instead (or, for a logo, a plain outline). Remove a line to take the picture back.
export function rejected() {
  const file = path.join(dataDir, 'rejected.json');
  return new Map(fs.existsSync(file) ? Object.entries(JSON.parse(fs.readFileSync(file, 'utf8'))) : []);
}

// The normalized webp files are not in git: they are written here and published on the server.
export const outDir = process.env.DC_OUT || path.join(originalsDir, 'out');

export function findOriginal(slug) {
  if (!fs.existsSync(originalsDir)) return null;
  const f = fs.readdirSync(originalsDir).find((n) => n.startsWith(slug + '.') && /\.(jpg|png|webp|gif|avif|svg)$/.test(n));
  return f ? path.join(originalsDir, f) : null;
}
