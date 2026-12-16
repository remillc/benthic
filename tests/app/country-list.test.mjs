// SPDX-License-Identifier: GPL-2.0
// The country list of the database importers (core/compat/benthic_countries.h) is generated from the import
// stylesheets' list (core/compat/xslt/benthic-geo.xsl): they must not drift apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('benthic_countries.h matches benthic-geo.xsl', () => {
  const script = fileURLToPath(new URL('../../tools/dev/gen-countries.cjs', import.meta.url));
  const r = spawnSync(process.execPath, [script, '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
