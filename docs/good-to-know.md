# Good to know

Features a diver may not find alone, kept for later: tips in the app, help texts, pages of the public site, release notes.
The form is not decided yet; this file only gathers what to tell.

One entry per feature:

- **What it does:** one or two sentences, from the diver's side, in plain words (`docs/ui-writing.md`).
- **For whom:** everyone, mobile, desktop, or Benthic+ only.
- **Where it could appear:** a tip, a help text, the site, the release notes.
- **Source:** the task or the code, to check that the entry is still true.

When a change makes such a feature, or changes one listed here, add or update its entry in the same commit.

---

## Note dives by hand on the boat, complete them from the dive computer

- **What it does:** a dive entered by hand (site, buddies, notes, photos) is completed by the dive computer's dive of
  the same day when the dives are downloaded or a file is imported. Benthic pairs them in order, day by day; when the
  counts differ, the diver picks the note of each downloaded dive. The computer gives the profile and the measurements,
  the note keeps everything else, and the merged dive keeps the note's number. « Annuler » takes the merge back.
- **For whom:** everyone; with Benthic+ a dive noted on the phone is completed by a download on the desktop and the
  other way round.
- **Where it could appear:** a tip after a dive is entered by hand, the help of the download, the site's feature pages.
- **Source:** task 2026-12-17-614; `app/src/lib/noted-merge.js`, `merge_noted_dives` in `core/libbenthic/edit.cpp`.

---

## Create a trip before leaving

- **What it does:** a trip can be made before its first dive, with its arrival and departure dates. The dives downloaded
  from a dive computer, imported or entered by hand whose start falls within those dates go into the trip by themselves.
  A dive already in another trip is not moved; a dive already in the logbook is not moved either.
- **For whom:** Benthic+ only (task 2026-12-17-615: the trip's dates, its form and the joining by dates are Benthic+ data;
  without Benthic+ nothing joins and no trip file is written).
- **Where it could appear:** a tip on the empty trip, the help of « Voyages », the site's feature pages.
- **Source:** task 2026-12-16-610; `app/src/lib/trip-joins.svelte.js`.
