---
"theme-switch-animation": patch
---

收紧受控模式主题同步观察范围，并仅在接受期望主题值时判定成功，避免无关 data-* 变更造成假同步。
