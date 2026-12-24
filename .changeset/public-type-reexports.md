---
"theme-switch-animation": patch
---

Re-export `MaskGeometry` and `QrGridMaskSpec` from the package entry (audit P1-01). Both types already appeared in public option signatures (`ResolvedAnimationOptions`), so generated declarations could reference them by name; the missing entry re-export risks downstream `TS2742` under `rollup-plugin-dts`. Type-only change, runtime bytes unchanged.