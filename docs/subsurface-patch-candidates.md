# Subsurface bugs: candidates for an upstream patch

Bugs found in Subsurface's code while working on Benthic. Benthic works around each one on its side (Subsurface is
never modified, see AGENTS.md). Nothing is submitted for now (Christian, 19 December 2026): this list is kept for a
possible patch later. When the pinned Subsurface commit contains a fix, remove Benthic's workaround and the entry.

## 1. MacDive import: « Canadian » units read as metric

- **Where:** `xslt/MacDive.xslt` (and the conversion templates of `xslt/commonTemplates.xsl` it calls).
- **Bug:** a MacDive XML export says its units in `<units>`: Metric, Imperial or Canadian. Canadian means depths in feet,
  pressures in psi, tank sizes in cubic feet, temperatures in Celsius. The stylesheet tests only `$units = 'Imperial'`,
  so a Canadian file is read as metric: a 54.7 m dive comes in at 179.5 m, a 100 cu ft tank at 3442 psi as
  100 L at 3442 bar. Desktop Subsurface shows the same values.
- **Benthic's workaround:** `app/src/lib/macdive-units.js` rewrites such a file as Imperial, its temperatures in
  Fahrenheit, before the core reads it (tests/app/macdive-units.test.mjs).
- **Possible patch:** in MacDive.xslt, pass `Imperial` to the depth, pressure, size and weight conversions when the
  units are Canadian, and keep Celsius for the temperatures.

## 2. Unknown cylinder use indexes `cylinderuse_text[-1]`

- **Where:** `core/equipment.cpp` `cylinderuse_from_text()` returns -1 for a word it does not know (a log written by
  another program or a newer version). `core/save-git.cpp` and `core/save-xml.cpp` guard the index
  (`use > OC_GAS && use < NUM_GAS_USE`), but `core/qthelper.cpp` (`get_gas_string` with `showUse`) reads
  `cylinderuse_text[cylinder_use]` without a check: out-of-bounds read.
- **Benthic's workaround:** `core/libbenthic/benthic.cpp` `get_dive` names an out-of-range use as « OC-gas »; the app
  names an unknown use the same way (`useKey`).
- **Possible patch:** check the range in qthelper.cpp, or have `cylinderuse_from_text()` fall back to `OC_GAS`.
