// Deep links: what an address means, the links the app shares, and which shared
// files are imported (app/src/lib/deep-link.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSharedFile, diveLink, importErrorKey, isSubsurfaceXml, parseLink } from '../../app/src/lib/deep-link.js';

test('both forms of an address mean the same thing', () => {
  for (const [custom, https] of [
    ['benthic://sites/12', 'https://benthicdivelog.app/sites/12'],
    ['benthic://plan/new', 'https://benthicdivelog.app/plan/new'],
    ['benthic://tools/', 'https://benthicdivelog.app/tools/'],
    ['benthic://dives/at/20121105T101500', 'https://benthicdivelog.app/dives/at/20121105T101500'],
  ]) {
    assert.deepEqual(parseLink(custom), parseLink(https), custom);
    assert.notEqual(parseLink(custom).kind, 'unknown', custom);
  }
});

test('a dive is found by its local start time', () => {
  assert.deepEqual(parseLink('https://benthicdivelog.app/dives/at/20121105T101500'), { kind: 'dive', stamp: '20121105T101500', date: '2012-11-05T10:15:00' });
  assert.equal(parseLink('https://benthicdivelog.app/dives/42').kind, 'unknown');
  assert.equal(parseLink('https://benthicdivelog.app/dives/at/2012-11-05').kind, 'unknown');
});

test('the links the app shares come back as the same dive and site', () => {
  const link = diveLink('2012-11-05T10:15:00');
  assert.equal(link, 'https://benthicdivelog.app/dives/at/20121105T101500');
  assert.equal(parseLink(link ?? '').kind, 'dive');
  assert.equal(diveLink('garbage'), null);
  // A site link shared before task 2026-12-08-554 removed « Lien » still opens the site.
  assert.deepEqual(parseLink('https://benthicdivelog.app/sites/305419896'), { kind: 'site', uuid: 305419896 });
});

test('sites, tools, planner and sections', () => {
  assert.deepEqual(parseLink('benthic://sites/7'), { kind: 'site', uuid: 7 });
  assert.deepEqual(parseLink('benthic://sites/'), { kind: 'route', section: 'sites', path: '/sites/' });
  assert.deepEqual(parseLink('benthic://sites'), { kind: 'route', section: 'sites', path: '/sites/' });
  assert.deepEqual(parseLink('benthic://tools/ead-mod'), { kind: 'route', section: 'tools', path: '/tools/ead-mod' });
  assert.deepEqual(parseLink('benthic://tools/ead-mod/'), { kind: 'route', section: 'tools', path: '/tools/ead-mod' });
  assert.deepEqual(parseLink('benthic://plan/new'), { kind: 'route', section: 'tools', path: '/plan/new' });
  assert.deepEqual(parseLink('benthic:///statistics/?x=1#y'), { kind: 'route', section: 'statistics', path: '/statistics/' });
  assert.deepEqual(parseLink('benthic://'), { kind: 'route', section: 'logbook', path: '/' });
  assert.deepEqual(parseLink('benthic://settings/planner'), { kind: 'route', section: 'account', path: '/settings/planner', over: true });
});

test('only listed screens open: no editor, account or delete', () => {
  for (const path of ['/dives/new', '/sites/new', '/sites/7/edit', '/account/delete', '/account', '/welcome', '/settings/computers/edit', '/download', '/plan/3', '/sites/abc', '/sites/-1'])
    assert.equal(parseLink('benthic:/' + path).kind, 'unknown', path);
});

test('another host, another scheme and http are not ours', () => {
  assert.equal(parseLink('https://example.com/sites/12').kind, 'unknown');
  assert.equal(parseLink('https://benthicdivelog.app.evil.com/sites/12').kind, 'unknown');
  assert.equal(parseLink('http://benthicdivelog.app/sites/12').kind, 'unknown');
  assert.equal(parseLink('https://user@benthicdivelog.app/sites/12').kind, 'unknown');
  assert.equal(parseLink('').kind, 'unknown');
  assert.equal(parseLink(/** @type {any} */ (undefined)).kind, 'unknown');
  assert.equal(parseLink('benthic://sites/%E0%A4%A').kind, 'unknown');
});

test('a file received from another app', () => {
  assert.deepEqual(parseLink('content://com.android.providers.downloads.documents/document/12'), { kind: 'file', uri: 'content://com.android.providers.downloads.documents/document/12' });
  assert.equal(parseLink('file:///var/mobile/Inbox/dives.ssrf').kind, 'file');
});

const SSRF = '<divelog program=\'subsurface\' version=\'3\'>\n<settings/>\n<dives>';

test('Subsurface XML is told by its root element', () => {
  assert.ok(isSubsurfaceXml(SSRF));
  assert.ok(isSubsurfaceXml('﻿<?xml version="1.0"?>\n<!-- <html> -->\n<divelog program="subsurface">'));
  assert.ok(isSubsurfaceXml('<?xml version="1.0"?><dives>'));
  assert.ok(!isSubsurfaceXml('<?xml version="1.0"?><uddf version="3.2.0">'));
  assert.ok(!isSubsurfaceXml('<html><divelog>'));
  assert.ok(!isSubsurfaceXml('Date,Depth\n2012-11-05,20'));
  assert.ok(!isSubsurfaceXml(''));
});

test('a shared file: contents decide, the name only gives the extension', () => {
  assert.deepEqual(checkSharedFile('dives.ssrf', SSRF, 1000), { ok: true, name: 'dives.ssrf' });
  assert.deepEqual(checkSharedFile('Export.XML', SSRF, 1000), { ok: true, name: 'Export.XML' });
  // Opaque or foreign name: the core needs an extension to read the format.
  assert.deepEqual(checkSharedFile('document 12', SSRF, 1000), { ok: true, name: 'document 12.ssrf' });
  assert.deepEqual(checkSharedFile('log.txt', SSRF, 1000), { ok: true, name: 'log.ssrf' });
  assert.deepEqual(checkSharedFile('', SSRF, 1000), { ok: true, name: 'import.ssrf' });
  assert.deepEqual(checkSharedFile('a/b\\c.ssrf', SSRF, 1000), { ok: true, name: 'c.ssrf' });
  // A good name does not save a wrong content.
  assert.deepEqual(checkSharedFile('dives.ssrf', '<html>', 1000), { ok: false, reason: 'NOT_A_LOGBOOK' });
  assert.deepEqual(checkSharedFile('dives.ssrf', SSRF, 0), { ok: false, reason: 'EMPTY' });
  // A logbook of a thousand dives with profiles is about 100 MB: it is accepted now that it is streamed to the cache (the limit was 100 MB, when the file went through the bridge as one string).
  assert.deepEqual(checkSharedFile('dives.ssrf', SSRF, 150 * 1024 * 1024), { ok: true, name: 'dives.ssrf' });
  assert.deepEqual(checkSharedFile('dives.ssrf', SSRF, 2 * 1024 * 1024 * 1024), { ok: false, reason: 'TOO_BIG' });
});

test('a shared file in another XML format the core reads goes to the import under a name the core reads', () => {
  const macDive = '<?xml version="1.0" encoding="UTF-8"?>\n<dives>\n<units>Imperial</units>\n<schema>2.2.0</schema>\n<dive>';
  assert.deepEqual(checkSharedFile('example-MacDive.xml', macDive, 1000), { ok: true, name: 'example-MacDive.xml' });
  // MacDive's <dives> root is not renamed .ssrf: .xml, the core picks the stylesheet from the root.
  assert.deepEqual(checkSharedFile('document 12', macDive, 1000), { ok: true, name: 'document 12.xml' });
  const heads = {
    'Suunto DM4': '<?xml version="1.0"?><Dive xmlns="http://www.suunto.com/schemas/DM4">',
    'Shearwater': '<?xml version="1.0"?><dive version="2.0">',
    JDiveLog: '<?xml version="1.0"?><JDiveLog>',
    'divelogs.de': '<?xml version="1.0"?><DIVELOGSDATA>',
    UDCF: '<?xml version="1.0"?><PROFILE>',
    'Diving Log': '<?xml version="1.0"?><DivingLog>',
    DiveLog: '<?xml version="1.0"?><Logbook>',
    AV1: '<?xml version="1.0"?><AV1>',
    Mares: '<?xml version="1.0"?><ExportTrak>',
    SDM: '<?xml version="1.0"?><SUUNTO>',
  };
  for (const [what, head] of Object.entries(heads)) assert.deepEqual(checkSharedFile('export.xml', head, 1000), { ok: true, name: 'export.xml' }, what);
  // A known extension is kept (the core reads a .dld or a .udcf by it); an unknown one becomes .xml, UDDF .uddf.
  assert.deepEqual(checkSharedFile('log.dld', heads['divelogs.de'], 1000), { ok: true, name: 'log.dld' });
  assert.deepEqual(checkSharedFile('log.txt', heads.JDiveLog, 1000), { ok: true, name: 'log.xml' });
  assert.deepEqual(checkSharedFile('share', '<?xml version="1.0"?><uddf version="3.2.0">', 1000), { ok: true, name: 'share.uddf' });
  // XML the core has no reader for stays refused.
  assert.deepEqual(checkSharedFile('page.xml', '<?xml version="1.0"?><html>', 1000), { ok: false, reason: 'NOT_A_LOGBOOK' });
  assert.deepEqual(checkSharedFile('feed.xml', '<?xml version="1.0"?><rss>', 1000), { ok: false, reason: 'NOT_A_LOGBOOK' });
});

test('import errors keep their message', () => {
  assert.equal(importErrorKey('NO_NEW_DIVES: x'), 'logbook.importNothingNew');
  assert.equal(importErrorKey('NO_DIVES'), 'logbook.importNoDives');
  assert.equal(importErrorKey('WRITE_LOCKED'), 'edit.writeLocked');
  assert.equal(importErrorKey('IMPORT_FAILED'), 'logbook.importFailed');
});

test('the links shared before the rename (opendives.app) still open the app', () => {
  assert.deepEqual(parseLink('https://opendives.app/dives/at/20121105T101500'), parseLink('https://benthicdivelog.app/dives/at/20121105T101500'));
  assert.equal(parseLink('https://opendives.app/sites/12').kind, 'site');
  assert.equal(parseLink('http://opendives.app/sites/12').kind, 'unknown');
});
