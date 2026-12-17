// The app's version (package.json), set by Vite at build time (vite.config.js).
declare const __APP_VERSION__: string;
declare const __APP_RELEASE_DATE__: string;
declare const __BC_DEV_ACCOUNTS__: boolean;
// Error reports (task 2026-12-06-528): the build's short git commit, and the core's version with the pinned Subsurface commit.
declare const __BUILD_COMMIT__: string;
declare const __CORE_VERSION__: string;
// The brands of dive computers and their logos (task 2026-12-17-619), from libdivecomputer and data/dive-computer-images.
declare const __DC_BRANDS__: { vendors: string[]; logos: { vendor: string; slug: string }[] };
