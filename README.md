# oc-site-assets

Public files for overachievercentral.com, served by jsDelivr. **Don't edit here.**
Source lives in the `overachiever-central` project; run `npm run publish:assets` there to copy them in.

| File | Purpose | URL |
|---|---|---|
| `courses.json` | Course data: add a course or set `"featured": true` | `https://cdn.jsdelivr.net/gh/cadenage/oc-site-assets@main/courses.json` |
| `course-cards.js` | Renders cards into `[data-courses]` containers | `https://cdn.jsdelivr.net/gh/cadenage/oc-site-assets@<tag>/course-cards.js` |
| `oc-popup.js` | Opens GHL popups from custom buttons, keyboard access, toast on form submit. Pages register popups with `ocPopups.push({...})` (see file header) | `https://cdn.jsdelivr.net/gh/cadenage/oc-site-assets@<tag>/oc-popup.js` |

After pushing a change to `courses.json`, purge the cache:
https://purge.jsdelivr.net/gh/cadenage/oc-site-assets@main/courses.json

For `course-cards.js` and `oc-popup.js`, create a release tag (e.g. `1.0.1`) and update the version in GHL's Body tracking code.
