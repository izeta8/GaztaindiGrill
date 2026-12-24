# Dark mode

Light and dark themes for the web, with the light one exactly as it was. Web only.

Branch: `feat/dark-mode`

## Decisions (user, 2026-12-24)

- The light colours do not change.
- In the end the theme follows the user's Home Assistant setting, on the web and in the phone app.
- First polish the theme, then decide the logic of which one shows when.
- A new item in the three-dot menu switches it by hand.

## Phase 1: the theme (done)

- `globals.css`: `.dark` on `<html>` turns the gray and slate scales over, so neutral classes need
  nothing else. White surfaces are `bg-card`, not `bg-white`. Colours take `dark:` variants.
- The dark greys are close to HA's own dark theme, since the app is shown inside it.
- The 3D model and the mode videos are nearly black: in dark a white line goes around their
  silhouette (`GrillOutline.tsx`, and a CSS filter on `.mode-video`). A soft light behind them came
  first and was dropped: the user did not like the halo. A CSS drop-shadow on the 3D canvas was
  dropped too, since it thickened the numbers. Where a video plays without transparency (Safari's
  MP4) it sits on a white card instead; not seen on a real Safari.
  The line is a faint grey with a short blur outwards: the user found a bright white one harsh.
- The floor shadow is white in dark (user's choice; a black one was hardly seen): fainter, narrower
  and softer than the light one. It has its own mesh (`GrillFloorShadow.tsx`), since drei's
  `ContactShadows` in white ended sharply and looked much stronger.
- Checked in the browser with the fake grill, at phone width in dark, and `/mode` and `/control` in light.
  Not checked: a real phone, Safari, the HA app.

## Phase 2: when each one shows (done)

- The menu has three options (user's choice): `Auto`, `Argia`, `Iluna`. A fixed pick stays until changed;
  `Auto` is the default and stores nothing.
- `Auto` reads the background colour of HA's page (`hass.themes.darkMode` came first and did not work
  in the real HA, where a custom theme gives false over a near black background) and watches the `style` of its `<html>` to hear it
  change (checked in HA's frontend source, `themes-mixin.ts`). Outside HA: `prefers-color-scheme`.
- Checked with a page that imitates HA's: at load, live changes, a fixed pick and going back to `Auto`.

## Next

- Deploy and try it in the real HA (root `CLAUDE.md`, "To try in real life", item 16).
