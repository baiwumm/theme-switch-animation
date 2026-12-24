---
"theme-switch-animation": minor
---

Fix `CIRCLE_BLUR` end-frame coverage (audit P0-01): the final `mask-size` is now derived from the farthest-corner distance plus a 3σ blur solid-core margin, and conflicts with the size budget (`BLUR_MAX_MASK_SIZE`, raised from 8000 to 16384) degrade effective blur (or fall back to an unblurred circle for extreme blur / extreme corner distances) instead of silently truncating coverage. Adds `getBlurCircleEndState` and `getBlurCircleSolidRadius`.
