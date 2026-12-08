// @ts-check
// Whether the device has a camera (task 2026-12-08-552: « Scanner un code QR » of the empty logbook is shown only then).

/**
 * True when the platform lists a video input. A platform that cannot list its devices (or refuses) answers true: every phone
 * and tablet Benthic runs on has a camera, and the scanner says so itself when it cannot open one.
 * @param {{ enumerateDevices?: () => Promise<{ kind: string }[]> }|undefined} [mediaDevices]
 * @returns {Promise<boolean>}
 */
export async function hasCamera(mediaDevices = globalThis.navigator?.mediaDevices) {
  if (typeof mediaDevices?.enumerateDevices !== 'function') return true;
  try {
    return (await mediaDevices.enumerateDevices()).some((d) => d.kind === 'videoinput');
  } catch {
    return true;
  }
}

/** What the screens read: `present` once the check answered (false until then). */
export const camera = $state({ present: false });
hasCamera().then((v) => (camera.present = v));
