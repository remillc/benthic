# Store badges

The official badges of the App Store and Google Play, used as they are (task 491): never redrawn, recoloured or cropped. `site/build.mjs` copies them to `build/site/assets/badges/` and shows them 46 px high, App Store first, with at least a quarter of their height as clear space.

| File | Source (downloaded by Christian on 4 December 2026) |
| --- | --- |
| `app-store-fr.svg` | Apple, `Download-on-the-App-Store/FRCA/Download_on_App_Store/Black_lockup/SVG/Download_on_the_App_Store_Badge_FRCA_RGB_blk_100517.svg` |
| `app-store-en.svg` | Apple, `Download-on-the-App-Store/US/Download_on_App_Store/Black_lockup/SVG/Download_on_the_App_Store_Badge_US-UK_RGB_blk_092917.svg` |
| `google-play-fr.svg` | Google, `GooglePlayBadge/Badge_GetItOnGP_frca_Digital_Fullcolor_GooglePlay.svg` |
| `google-play-en.svg` | Google, `GooglePlayBadge/Badge_GetItOnGP_enus_Digital_Fullcolor_GooglePlay.svg` |

German and Spanish have no badges here yet: `build.mjs` shows the English ones for them and warns. Add `app-store-de.svg`, `google-play-de.svg`, `app-store-es.svg` and `google-play-es.svg` from Apple's and Google's archives (DE and ES folders) to show theirs.

A new language takes the matching country folder of Apple's archive (black lockup, SVG) and the matching file of Google's, named `app-store-<language>.svg` and `google-play-<language>.svg`. The store addresses the badges link to are in `STORES`, in `site/build.mjs`.
