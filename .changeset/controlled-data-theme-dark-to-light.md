---
"theme-switch-animation": patch
---

Fix controlled-mode sync for attribute-based themes switching dark → light (audit P0-02). `waitForThemeSync` now requires all present known theme attributes (`data-theme`, `data-color-mode`, `data-mode`) to match the target value and rejects a conflicting `dark` class instead of treating a missing `dark` class as synced. If the attribute is never updated, it resolves `false` after 300ms and the adapters skip the transition (`SKIP_TRANSITION`).
