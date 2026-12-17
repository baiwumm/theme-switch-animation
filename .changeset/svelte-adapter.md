---
"theme-switch-animation": minor
---

新增 Svelte 4+（含 SvelteKit）适配：`theme-switch-animation/svelte` 导出 `createThemeAnimation`（store + action，转场回调内 `await tick()`），支持非受控与受控模式（`isDark` 支持布尔与 `Readable<boolean>` store）。
