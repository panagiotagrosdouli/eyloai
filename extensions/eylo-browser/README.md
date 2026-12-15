# EYLO Browser — development preview

A minimal Manifest V3 Chromium extension. Not published in a browser store. Load this directory using Chrome/Edge's extension developer mode → Load unpacked.

- Click the extension action and then **Read current tab**. Review the title and optional DOI.
- Download a local, unverified reference JSON, or edit the public query and open EYLO discovery explicitly.
- Only exact HTTPS DOI resolver links supply DOI metadata. Ordinary page URLs, fragments, query strings and page contents are not exported.
- Only the temporary `activeTab` permission is requested. No host permissions, background worker, content scripts, persistent storage, credentials or automatic network capture.
- Local JSON is not a library import receipt. No automatic authenticated import or sync exists. Do not export sensitive titles or identifiers.

Manual acceptance still required: load unpacked, check permission list, capture a DOI and a normal HTTPS tab, reject restricted schemes, edit title, download JSON, open search, inspect extension network activity, and test keyboard navigation. Do not publish until reviewed.

Reference: https://developer.chrome.com/docs/extensions/get-started/tutorial/scripts-activetab
