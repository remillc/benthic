# Store badges

The official badges of the App Store and Google Play, used as they are (task 491): never redrawn, recoloured or cropped. `site/build.mjs` copies them to `build/site/assets/badges/` and shows them 46 px high, App Store first, with at least a quarter of their height as clear space.

| File | Source (downloaded by Christian on 4 December 2026) |
| --- | --- |
| `app-store-fr.svg` | Apple, `Download-on-the-App-Store/FRCA/Download_on_App_Store/Black_lockup/SVG/Download_on_the_App_Store_Badge_FRCA_RGB_blk_100517.svg` |
| `app-store-en.svg` | Apple, `Download-on-the-App-Store/US/Download_on_App_Store/Black_lockup/SVG/Download_on_the_App_Store_Badge_US-UK_RGB_blk_092917.svg` |
| `google-play-fr.svg` | Google, `GooglePlayBadge/Badge_GetItOnGP_frca_Digital_Fullcolor_GooglePlay.svg` |
| `google-play-en.svg` | Google, `GooglePlayBadge/Badge_GetItOnGP_enus_Digital_Fullcolor_GooglePlay.svg` |
| `app-store-de.svg` | Apple, `Download-on-the-App-Store/DE/Download_on_App_Store/Black_lockup/SVG/Download_on_the_App_Store_Badge_DE_RGB_blk_092917.svg` (added on 9 December 2026) |
| `app-store-es.svg` | Apple, `Download-on-the-App-Store/ES/Download_on_App_Store/Black_lockup/SVG/Download_on_the_App_Store_Badge_ES_RGB_blk_100217.svg` (added on 9 December 2026) |
| `google-play-de.svg` | Google, `Badge_GetItOnGP_dede_Digital_Fullcolor_GooglePlay.svg` (added on 9 December 2026) |
| `google-play-es.svg` | Google, `Badge_GetItOnGP_eses_Digital_Fullcolor_GooglePlay.svg` (Spain; added on 9 December 2026) |
| `app-store-ja.svg` | Apple, toolbox.marketingtools.apple.com, black badge JP (`Download_on_the_App_Store_Badge_JP_RGB_blk`; added on 18 December 2026) |
| `google-play-ja.svg` | Google, `Badge_GetItOnGP_jajp_Digital_Fullcolor_GooglePlay.svg` (added on 18 December 2026) |
| `app-store-it.svg` | Apple, toolbox.marketingtools.apple.com, black badge IT (`Download_on_the_App_Store_Badge_IT_RGB_blk`; added on 18 December 2026) |
| `google-play-it.svg` | Google, `Badge_GetItOnGP_itit_Digital_Fullcolor_GooglePlay.svg` (added on 18 December 2026) |
| `app-store-ko.svg` | Apple, toolbox.marketingtools.apple.com, black badge KR (`Download_on_the_App_Store_Badge_KR_RGB_blk`; added on 18 December 2026) |
| `google-play-ko.svg` | Google, `Badge_GetItOnGP_kokr_Digital_Fullcolor_GooglePlay.svg` (added on 18 December 2026) |
| `app-store-zh.svg` | Apple, toolbox.marketingtools.apple.com, black badge CNSC (`Download_on_the_App_Store_Badge_CNSC_RGB_blk`; added on 18 December 2026) |
| `google-play-zh.svg` | Google, `Badge_GetItOnGP_zhcn_Digital_Fullcolor_GooglePlay.svg` (added on 18 December 2026) |

A new language takes the matching country folder of Apple's archive (black lockup, SVG) and the matching file of Google's, named `app-store-<language>.svg` and `google-play-<language>.svg`. The store addresses the badges link to are in `STORES`, in `site/build.mjs`.
