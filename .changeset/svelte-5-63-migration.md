---
"theme-switch-animation": patch
---

Svelte 5.63 迁移：`trigger` 补齐 `Action<T, void>` 类型以兼容 Svelte 5 的 `fromAction(trigger)`，同时保留 Svelte 4 `use:trigger` 的运行时兼容；README 与示例改用 `{@attach}` / `class` 对象写法。开发依赖 Svelte 升级至 5.63.0，无运行时行为变化。
