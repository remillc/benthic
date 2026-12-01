// @ts-check
// MapLibre and its style sheet, loaded together when a map is first drawn (not with the first screen).

/** @returns {Promise<any>} the maplibre-gl module */
/**
 * Whether this device can draw a map: MapLibre needs WebGL. A device without it (the iOS Simulator in a virtual machine with
 * no graphics card, a browser with WebGL turned off) gets « Carte indisponible sur cet appareil » instead of an empty pane.
 * @returns {boolean}
 */
export function webglAvailable() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export async function loadMapLibre() {
  const [module] = await Promise.all([import('maplibre-gl'), import('../maplibre.css')]);
  return module;
}
