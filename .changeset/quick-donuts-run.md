---
"theme-switch-animation": patch
---

为 blurMaskCache 增加 64 条 LRU 上限，避免长时间运行或反复调参时模块级缓存无界增长。
