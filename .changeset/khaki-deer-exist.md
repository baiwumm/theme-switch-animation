---
"theme-switch-animation": patch
---

统一降级路径的错误语义：domUpdate 同步抛错时返回会 reject 的 finished，正常更新仍保持同步落地。
