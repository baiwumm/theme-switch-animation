---
"theme-switch-animation": patch
---

Nuxt 模块在 `@nuxt/kit` 3.0.0–3.5.3 下通过 `addTemplate` + `prepare:types` 兼容注册补齐 `ThemeAnimationType` / `ThemeAnimationDirection` / `ThemeAnimationCellShape` 全局类型（此前因缺少 `addTypeTemplate` 被整体跳过），使 `>=3` 的 peer 区间与「全局类型免 import」契约在全区间一致。
