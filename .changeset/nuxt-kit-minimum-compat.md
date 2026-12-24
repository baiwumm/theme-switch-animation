---
"theme-switch-animation": patch
---

修正 Nuxt 模块在声明的 `@nuxt/kit >=3` 早期版本上无法加载：`addTypeTemplate` 到 kit 3.5.4 才导出，静态命名导入会让 3.0.0–3.5.3 在 ESM 链接阶段直接抛错。改为命名空间访问 + 运行时守卫：早期 3.x 仍可加载并保留 `defineNuxtModule` / `meta`，只是跳过全局类型补充，开发态提示升级。
