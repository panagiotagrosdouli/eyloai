# EYLO identity — 17 December 2026

The founder selected the blue open-book symbol and serif EYLO wordmark supplied in the LinkedIn artwork. The SVGs in this directory are vector adaptations of those two references, not the later generated sparkle variant. They preserve the six-panel silhouette, negative-space center and navy-to-blue palette. The paths approximate the supplied raster artwork; they are not the original editable source files.

- `eylo-identity-logo.svg`: horizontal lockup for the GitHub README and light-background communications.
- `eylo-identity-symbol.svg`: square symbol for profile/app artwork preparation.

The GitHub README uses the new lockup. Existing application theme assets and EYRA artwork remain unchanged in this scoped change; migrating the runtime brand requires coordinated responsive, dark-mode, favicon and PWA acceptance. No ownership or license change is implied.

## Application asset rollout

The existing `eylo-light.svg` and `eylo-dark.svg` paths now carry the same six-panel geometry and serif wordmark, with a transparent background. The dark variant uses lighter blue upper panels and light lettering for contrast. The favicon `eylo-mark.svg` and PWA `eylo-app-icon.svg` use the same symbol on an opaque white rounded tile. Existing base-relative URLs, accessible labels, component sizes and EYRA assets remain unchanged. Other historical artwork is retained. The source regression checks and subpath browser asset checks cover identity consistency; visual layout and installation acceptance must still be verified on a rendered deployment.
