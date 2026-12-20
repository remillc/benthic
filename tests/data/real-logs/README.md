# Real dive logs

Files exported by other dive log programs, kept as samples for import work and tests. Each one is a real export,
with personal data replaced (people's names, serial numbers); dive data, sites and gear are left as exported.

| File | Program | What it shows |
|---|---|---|
| `macdive-imperial-gear.xml` | MacDive (XML export, `macdive_logbook.dtd`), one dive, December 2026 | `<units>Imperial</units>` with temperatures in °C (the « Canadian » setting, see app/src/lib/macdive-units.js), and a `<gear>` block of seven pieces (type, manufacturer, name, serial) that Subsurface's import drops |

Replaced: the buddies (« Buddy One », « Bu ») and the dive computer's serial number (`0000A001`).

Add a new sample here with a line in this table. Never add a log that still holds someone's name, address, email,
phone number or serial numbers.
