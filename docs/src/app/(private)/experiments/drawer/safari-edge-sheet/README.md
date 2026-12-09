# Mobile Safari edge sheet

Run the docs app and visit `/experiments/drawer/safari-edge-sheet` in Mobile Safari.
Toggle **Use Safari screen alignment** to compare with a regular viewport-contained
sheet. On a recognized portrait layout the backdrop and sheet can paint behind the
native toolbar; buttons stay inside the visible area. This experiment deliberately
falls back outside the measured profiles and does not change Drawer defaults.

The device and toolbar measurements and corner-path math come from
[SkyWT's Rounded Drawer](https://github.com/Skywt2003/rounded-drawer/tree/e1ab734ae029eb55cd93a4e2e9cbec123d515a7b)
under the MIT license (see `geometry/LICENSE.rounded-drawer`). The demo uses existing
Base UI Drawer parts and does not add a runtime dependency or a public API.

For device review, compare the sheet with alignment enabled and disabled in
Compact, Bottom and Top toolbar modes. Check that a button stays unobscured,
repeat with the keyboard visible, and verify that rotation, zoom, and unknown
profiles fall back to a regular sheet. The simulator does not replace physical
device testing.
