---
"theme-switch-animation": patch
---

Fix Svelte controlled `isDark` derivation and dynamic subscriptions (audit P0-04). In controlled mode `$isDark` is derived from the external `isDark` option or `Readable<boolean>` store instead of being optimistically overwritten on click — a no-op or throwing `onChange` leaves `$isDark`, `<html>` and `localStorage` consistent with the external truth (errors still reject `finished` without unhandled rejections). Rebinding between booleans and stores, replacing one store with another, and switching controlled ↔ uncontrolled now re-establish subscriptions and release old ones on change and on unmount. Browser-only subscriptions and lifecycle hooks stay SSR-safe.
