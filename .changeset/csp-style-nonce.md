---
"theme-switch-animation": patch
---

CSP：转场注入的 `<style>` 会自动沿用页面已有的 nonce（`script[nonce]` / `style[nonce]`，含空串回落），基于 nonce 的严格 `Content-Security-Policy` 无需额外配置；没有凭据时行为不变，仍需 `style-src 'unsafe-inline'`。中英 README 补 CSP 说明（`style-src` / `img-src data:` 与两类拦截各自的表现）。