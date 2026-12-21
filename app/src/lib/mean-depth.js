// @ts-check
// The running average depth at the profile's cursor (task 2026-12-21-640): « Moy. 21,4 m » in the values bar, the mean
// depth from the start of the dive to the cursor. Worked out as Subsurface works out a dive's mean depth
// (divecomputer.cpp, fixup_dc_duration()): the depth weighted by time, segment by segment (the mean of a segment's two
// ends), ignoring the segments at the surface (both ends at 75 cm or less). At the last sample it is the dive's mean depth.

/** Subsurface's SURFACE_THRESHOLD (divecomputer.h): only below 75 cm is it really diving. */
export const SURFACE_THRESHOLD_MM = 750;

/**
 * The mean depth from the start to each sample.
 * @param {number[]} times seconds, in order
 * @param {number[]} depths mm, one per time
 * @returns {number[]} mm, rounded as Subsurface rounds it; 0 while no time under water has passed
 */
export function runningMeanDepth(times, depths) {
  /** @type {number[]} */
  const out = [];
  let duration = 0;
  let depthTime = 0;
  let lastTime = 0;
  let lastDepth = 0;
  for (let i = 0; i < times.length; i++) {
    const time = times[i];
    const depth = depths[i];
    if (depth >= 0) {
      if (depth > SURFACE_THRESHOLD_MM || lastDepth > SURFACE_THRESHOLD_MM) {
        duration += time - lastTime;
        depthTime += ((time - lastTime) * (depth + lastDepth)) / 2;
      }
      lastDepth = depth;
      lastTime = time;
    }
    out.push(duration > 0 ? Math.floor((depthTime + duration / 2) / duration) : 0);
  }
  return out;
}
