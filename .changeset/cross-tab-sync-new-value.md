---
"theme-switch-animation": patch
---

Fix uncontrolled cross-tab sync (audit P0-03). `observeThemeClass` now applies a valid `event.newValue` (`'dark'` / `'light'`) from matching `storage` events (validated by `key` and `storageArea`) to the local `<html>` class instead of only re-reading the unchanged class. It never writes back to `localStorage` (no cross-tab ping-pong loop), and `removeItem`, `clear()` or invalid/unknown values leave the current DOM theme unchanged.
