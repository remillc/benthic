// Size caps on what an import inflates (security assessment F6): a crafted .benthic archive or a crafted set of QR codes
// is refused before the app allocates, or writes, what its headers announce.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { entryChunks, readCentralDirectory, readEntry, ZipError, MAX_ENTRY_SIZE, MAX_MEMORY_ENTRY } from '../../app/src/lib/zip-read.js';
import { BenthicImportError, inspectBenthic } from '../../app/src/lib/benthic-import.js';
import { decodeTexts, encodeTransfer, MAX_TRANSFER_BYTES } from '../../app/src/lib/qr-transfer.js';

/** @param {Uint8Array} bytes */
const memorySource = (bytes) => ({ size: bytes.length, read: async (offset, length) => bytes.slice(offset, Math.min(bytes.length, offset + length)) });

/**
 * A one-entry archive whose central directory announces `size` inflated bytes (ZIP64 extra field when over 32 bits).
 * @param {string} name @param {Uint8Array} data the entry's bytes as stored @param {number} method @param {number} size
 */
function archive(name, data, method, size) {
  const nameBytes = new TextEncoder().encode(name);
  const local = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(8, method, true);
  lv.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);
  const big = size >= 0xffffffff;
  const extra = big ? 12 : 0;
  const cd = new Uint8Array(46 + nameBytes.length + extra);
  const cv = new DataView(cd.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(10, method, true);
  cv.setUint32(20, data.length, true);
  cv.setUint32(24, big ? 0xffffffff : size, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint16(30, extra, true);
  cv.setUint32(42, 0, true);
  cd.set(nameBytes, 46);
  if (big) {
    cv.setUint16(46 + nameBytes.length, 1, true);
    cv.setUint16(48 + nameBytes.length, 8, true);
    cv.setBigUint64(50 + nameBytes.length, BigInt(size), true);
  }
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, cd.length, true);
  ev.setUint32(16, local.length + data.length, true);
  const out = new Uint8Array(local.length + data.length + cd.length + end.length);
  out.set(local, 0);
  out.set(data, local.length);
  out.set(cd, local.length + data.length);
  out.set(end, local.length + data.length + cd.length);
  return out;
}

test('an entry that announces more than the per-entry cap is refused when the directory is read', async () => {
  const bytes = archive('dive-media/huge.mp4', new Uint8Array(4), 0, MAX_ENTRY_SIZE + 1);
  await assert.rejects(readCentralDirectory(memorySource(bytes)), (e) => e instanceof ZipError && e.code === 'ZIP_TOO_BIG');
  // The import reports it as a file it cannot read, through the existing error path.
  await assert.rejects(inspectBenthic(memorySource(bytes)), (e) => e instanceof BenthicImportError && e.code === 'NOT_BENTHIC');
});

test('an entry read whole is refused before anything is allocated when it announces more than the memory cap', async () => {
  let reads = 0;
  const source = { size: 1e12, read: async () => (reads++, new Uint8Array(0)) };
  const entry = { name: 'manifest.json', method: 0, flags: 0, crc: 0, csize: 10, size: MAX_MEMORY_ENTRY + 1, offset: 0 };
  await assert.rejects(readEntry(source, entry), (e) => e instanceof ZipError && e.code === 'ZIP_TOO_BIG');
  assert.equal(reads, 0);
  // A manifest over the cap: the archive is not one Benthic could have written.
  const bytes = archive('manifest.json', new Uint8Array(4), 0, MAX_MEMORY_ENTRY + 1);
  await assert.rejects(inspectBenthic(memorySource(bytes)), (e) => e instanceof BenthicImportError && e.code === 'NOT_BENTHIC');
});

test('a deflate stream that inflates past its announced size stops at once', async () => {
  const inflated = new Uint8Array(8 * 1024 * 1024);
  const packed = new Uint8Array(deflateRawSync(inflated));
  const bytes = archive('data/gear/a.json', packed, 8, 100);
  const [entry] = await readCentralDirectory(memorySource(bytes));
  let yielded = 0;
  await assert.rejects(
    (async () => {
      for await (const chunk of entryChunks(memorySource(bytes), entry)) yielded += chunk.length;
    })(),
    (e) => e instanceof ZipError && e.code === 'ZIP_ENTRY',
  );
  assert.ok(yielded <= 100, `${yielded} bytes handed on`);
});

test('a real-sized entry still reads', async () => {
  const text = new TextEncoder().encode(JSON.stringify({ app: 'Benthic', files: [] }));
  const bytes = archive('manifest.json', new Uint8Array(deflateRawSync(text)), 8, text.length);
  const [entry] = await readCentralDirectory(memorySource(bytes));
  assert.deepEqual(await readEntry(memorySource(bytes), entry), text);
});

test('QR codes that inflate past the transfer cap are refused as corrupt; a real dive still decodes', async () => {
  // Zeros deflate about a thousandfold: a few hundred codes would inflate to gigabytes without the cap.
  const bomb = await encodeTransfer({ kind: 'd', label: 'x', xml: 'a'.repeat(MAX_TRANSFER_BYTES + 1) });
  assert.ok(bomb.chunks.length <= 999, `${bomb.chunks.length} codes`);
  await assert.rejects(decodeTexts(bomb.chunks), /CORRUPT/);
  const xml = `<divelog><dives><dive number="1">${'<sample time="1:00 min" depth="10.0 m" />'.repeat(36000)}</dive></dives></divelog>`;
  const real = await encodeTransfer({ kind: 'd', label: 'Long dive', xml });
  assert.equal((await decodeTexts(real.chunks)).xml, xml);
});
