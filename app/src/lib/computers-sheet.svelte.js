// @ts-check
// « Ordinateurs de cette plongée » opened from outside the dive's fields (task 2026-12-21-641: the last item of the profile's
// computer selector). The sheet lives in components/DesktopDiveFields.svelte; a page may hold several of those (a phone shows
// every tab one after the other): the first one showing that dive takes the request.

export const computersSheetRequest = $state({ diveId: 0, count: 0, taken: 0 });

/** @param {number} diveId */
export function requestComputersSheet(diveId) {
  computersSheetRequest.diveId = diveId;
  computersSheetRequest.count++;
}
