---
"theme-switch-animation": patch
---

修正四处运行时边界，并公开三个此前藏在私有包里的类型：

- `domUpdate` 抛出的异常不再被浏览器掩盖的 `AbortError` 静默——`finished` reject 的是你的错误；`startViewTransition` 同步抛错时函数不再同步 throw，而是返回 rejected `finished`，两边同时失败时用 `AggregateError` 一并带上两个原因。
- `darkClassName` 必须是单个 class token（含空白 / 空串回落 `dark`），并在 React / Vue / Svelte 适配层挂载时锁定：观察器与 toggle 共用同一 token，运行中改它需要重挂载。
- `duration` 超过 `MAX_ANIMATION_DURATION`（60000ms）截断到上限，CSS 变量与清理定时器同源——避免 `setTimeout` 的 32 位溢出让样式在动画中途被清理。
- 新增类型导出 `RunThemeTransitionParams` / `RunThemeTransitionResult` / `WaitForThemeSyncOptions`（另有运行时常量 `MAX_ANIMATION_DURATION` 与 `sanitizeDuration`）。