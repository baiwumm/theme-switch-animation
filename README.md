# 🌗 theme-switch-animation

[![npm version](https://img.shields.io/npm/v/theme-switch-animation.svg)](https://www.npmjs.com/package/theme-switch-animation)
[![npm downloads](https://img.shields.io/npm/dm/theme-switch-animation.svg)](https://www.npmjs.com/package/theme-switch-animation)
[![minzipped size](https://img.shields.io/bundlephobia/minzip/theme-switch-animation.svg)](https://bundlephobia.com/package/theme-switch-animation)
[![node](https://img.shields.io/node/v/theme-switch-animation.svg)](https://www.npmjs.com/package/theme-switch-animation)
[![CI](https://github.com/baiwumm/theme-switch-animation/actions/workflows/ci.yml/badge.svg)](https://github.com/baiwumm/theme-switch-animation/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/baiwumm/theme-switch-animation/blob/main/LICENSE)

**[English](https://github.com/baiwumm/theme-switch-animation/blob/main/README.md) · [中文](https://github.com/baiwumm/theme-switch-animation/blob/main/docs/README.zh-CN.md)**

Theme switching, but as an animation: the new theme is revealed over the old one by a mask — a
circle, a polygon, blinds, a ripple, a clock sweep, a curtain — instead of a hard flip. Built on the
browser's [View Transitions API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API).
15 animation types, 11 of them support `reverse`. React 18+, Vue 3+, Svelte 4+ (incl. SvelteKit),
Next.js (App Router), Nuxt 3+.

<p align="center">
  <a href="https://v.douyin.com/Wz6_MZOcwOE/">
    <img src="https://raw.githubusercontent.com/baiwumm/theme-switch-animation/main/assets/video/theme-switch-animation-promo-cover-16x9.png" width="760"
         alt="theme-switch-animation promo video (57s)" />
  </a>
</p>

> 📚 **Full documentation** — https://theme-switch-animation.baiwumm.com (install guide, a gallery you
> can play with, every parameter and the FAQ; the site is currently Chinese-only).

## ✨ Features

- 🔀 **Cross-framework** — one framework-agnostic core, thin adapters: React hook, Vue composable, Svelte action + stores, Nuxt module with auto-imports.
- 🎨 **15 mask animations** — circle / polygon family, strips, scan, cell grid, ripple, clock sweep, fan, curtain; see the table below.
- 🔌 **Controlled mode** — works with `next-themes` and `@nuxtjs/color-mode`; the library never owns your theme state.
- 🔄 **Multi-instance & cross-tab sync** — in uncontrolled mode `isDark` mirrors the `<html>` class; other tabs write `localStorage` and this tab applies a valid `event.newValue` (`'dark'` / `'light'`) to its own `<html>` class via `storage` (no `localStorage` write-back, so no ping-pong loop; `removeItem` / `clear()` / invalid values leave the current DOM theme unchanged).
- 🛟 **Graceful degradation** — no View Transitions, SSR, or `prefers-reduced-motion: reduce` → instant switch, state always correct.

## 📦 Install

```bash
pnpm add theme-switch-animation
```

## 🚀 Quick start

### ⚛️ React / Next.js (client component)

```tsx
import { ThemeAnimationType, useThemeAnimation } from 'theme-switch-animation/react'

export function ThemeToggle() {
  const { ref, toggleTheme, isDark, finished } = useThemeAnimation({
    animationType: ThemeAnimationType.CIRCLE,
    duration: 750,
    reverse: 'auto', // darken: expand from the trigger, lighten: collapse into it
  })
  return (
    <button ref={ref} onClick={toggleTheme}>
      {isDark ? '🌙' : '☀️'}
    </button>
  )
}
```

`finished` resolves when the current transition ends (immediately when degraded). Except for skipped transitions (`AbortError`), errors reject `finished`. The library attaches a silent catch to prevent global `unhandledrejection` noise, but you must still handle rejections when explicitly awaiting it. A `domUpdate` error always wins over the browser's skipped-transition `AbortError`, so your own error is what `finished` rejects with. If `startViewTransition` throws synchronously the call still returns `{ animated: false, finished }` (it never throws); when `domUpdate` also fails, `finished` rejects with an `AggregateError` carrying both errors.

### 🔌 Controlled mode (`next-themes`)

```tsx
const { resolvedTheme, setTheme } = useTheme() // next-themes
const { ref, toggleTheme } = useThemeAnimation({
  isDark: resolvedTheme === 'dark',
  onChange: (next) => setTheme(next ? 'dark' : 'light'),
  reverse: 'auto',
})
```

The library does not touch `localStorage` or the `<html>` class; it waits for your theme system to
write the DOM before taking the screenshot, and falls back to an instant switch if that takes longer
than 300 ms. "Synced" means no conflict between the known signals: `class` plus the known theme
attributes `data-theme` / `data-color-mode` / `data-mode` (other `data-*` attributes are ignored), and
if a known attribute is present its value must match the target — so a `data-theme="dark"` attribute
switching to light never resolves early just because there is no `dark` class.

### 💚 Vue 3

```vue
<script setup lang="ts">
import { ThemeAnimationType, useThemeAnimation } from 'theme-switch-animation/vue'

const { triggerRef, toggleTheme, isDark } = useThemeAnimation<HTMLButtonElement>({
  animationType: ThemeAnimationType.CIRCLE,
})
</script>

<template>
  <button ref="triggerRef" @click="toggleTheme">{{ isDark ? '🌙' : '☀️' }}</button>
</template>
```

### 🧡 Svelte 4+ / SvelteKit

Svelte 5.29+ (`fromAction` + `{@attach}` attachment):

<!-- svelte-doc-sample: 5 -->
```svelte
<script lang="ts">
  import { fromAction } from 'svelte/attachments'
  import { ThemeAnimationType, createThemeAnimation } from 'theme-switch-animation/svelte'

  const { trigger, toggleTheme, isDark } = createThemeAnimation<HTMLButtonElement>({
    animationType: ThemeAnimationType.CIRCLE,
    reverse: 'auto',
  })

  const attachTrigger = fromAction(trigger)
</script>

<button {@attach attachTrigger} onclick={toggleTheme}>
  {$isDark ? '🌙' : '☀️'}
</button>
```

Svelte 4 (and Svelte 5.0–5.28 without `svelte/attachments`) — standard action directive + `on:click`:

<!-- svelte-doc-sample: 4 -->
```svelte
<script lang="ts">
  import { ThemeAnimationType, createThemeAnimation } from 'theme-switch-animation/svelte'

  const { trigger, toggleTheme, isDark } = createThemeAnimation({
    animationType: ThemeAnimationType.CIRCLE,
    reverse: 'auto',
  })
</script>

<button use:trigger on:click={toggleTheme}>
  {$isDark ? '🌙' : '☀️'}
</button>
```

Do not mix the two generations: on Svelte 4, `use:trigger` with `onclick` fails type-checking under
`<script lang="ts">` (`TS2322`) and compiles to an inert HTML attribute string at runtime (plain `<script>`
is not strictly type-checked, so always write `on:click` with `use:trigger`). The Svelte entry exports
`createThemeAnimation` (not `useThemeAnimation`); `isDark` / `finished` are readable stores. `finished`
is the Promise of the latest transition and rejects on errors other than a skipped transition (`AbortError`);
the library attaches a silent `catch` to avoid global `unhandledrejection` noise, so callers who explicitly
`await` it should still handle rejections themselves. In controlled mode `isDark` accepts a boolean or a
`Readable<boolean>` store, and `$isDark` is always derived from that external source: clicks only call
`onChange` (no optimistic override when `onChange` is a no-op or throws), external boolean edits and
`boolean ↔ store` rebinding re-subscribe without leaking old stores, and controlled ↔ uncontrolled
switching is supported.

### 💚 Nuxt 3+

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['theme-switch-animation/nuxt'],
})
```

`useThemeAnimation`, `ThemeAnimationType`, `ThemeAnimationDirection`, `SKIP_TRANSITION`, `observeThemeClass` and
`THEME_STORAGE_KEY` are auto-imported. The module also registers global types `ThemeAnimationType`,
`ThemeAnimationDirection`, and `ThemeAnimationCellShape` (usable without `import type` across the whole
`@nuxt/kit >=3` range; on kit 3.0.0–3.5.3 without `addTypeTemplate` it falls back to `addTemplate` + `prepare:types`).

## 🎬 Animation types

| Types | What it looks like | Options |
| --- | --- | --- |
| `CIRCLE` / `CIRCLE_BLUR` | Circle expanding from the trigger element (optionally with a blurred edge) | `reverse`, `blurAmount` |
| `SQUARE` / `DIAMOND` / `RECTANGLE` / `TRIANGLE` / `HEXAGON` | Polygon expanding from the trigger element | `reverse` |
| `STAR` | Polygon expanding from the trigger element | — |
| `BLINDS` / `SCAN` / `QR_GRID` | Slats opening, hard-edge scan with a light beam, cell grid | `direction`, `slatWidth`, `cellSize`, `cellShape` |
| `RIPPLE` | Water surface with a wave band and two decaying rings | `waveWidth`, `reverse` |
| `CLOCK_SWEEP` | Conic sweep from 12 o'clock; `reverse` sweeps counter-clockwise | `reverse` |
| `FAN` | Wedge blades opening from the hub; `reverse` closes them | `bladeCount`, `reverse` |
| `CURTAIN` | Both halves push out from the center; `reverse` closes them | `direction` (axis), `reverse` |

`reverse` is `boolean | 'auto'`: `'auto'` expands when darkening and collapses when lightening. It is
orthogonal to `direction` (which decides the axis) and applies to the 11 types marked above.

## 🧩 API

### `useThemeAnimation(options)`

| Option | Type | Default | Notes |
| --- | --- | --- | --- |
| `animationType` | `ThemeAnimationType` | `CIRCLE` | one of the 15 types |
| `duration` | `number` | `750` | milliseconds, clamped to `60000` (keeps the cleanup timer inside `setTimeout`'s 32-bit ceiling) |
| `easing` | `string` | `'ease-in-out'` | CSS timing function (`linear()` included); invalid values silently fall back to `'ease-in-out'`. Validation uses browser `CSS.supports`, so when mask CSS is generated in SSR/Node (no `CSS.supports`) a custom value also falls back to `'ease-in-out'` while the browser-side transition uses your custom easing |
| `reverse` | `boolean \| 'auto'` | `false` | 11 types; ignored by the rest |
| `direction` | `'ltr' \| 'rtl' \| 'ttb' \| 'btt'` | `'ltr'` | `BLINDS` / `SCAN` / `QR_GRID`, plus the axis of `CURTAIN`; `ThemeAnimationDirection` constants are also exported |
| `darkClassName` | `string` | `'dark'` | single class token (whitespace falls back to `'dark'`); locked at mount — remount to change it |
| `isDark` + `onChange` | — | — | both present → controlled mode |

Type-specific: `blurAmount` (2, positive finite; `CIRCLE_BLUR` only — the end-frame `mask-size` is derived from
the farthest-corner distance plus a 3σ blur margin so the final frame is fully opaque at every corner, and
when the required size exceeds the 16384px size budget the effective blur is reduced; only if even an
unblurred circle cannot reach the farthest corner does the mask exceed that cap — coverage always wins.
Extreme blur values without a 3σ solid core degrade to a plain circle), `slatWidth` (72, 16–200), `cellSize` (64, 16–200),
`cellShape` (`'square' | 'dot'`, default `'square'`), `waveWidth` (18, 8–60), `bladeCount`
(8, 4–16 integer). Unknown or out-of-range values silently fall back to the default.

Returns `{ ref, toggleTheme, isDark, finished }` — Vue exposes `triggerRef`, with `isDark` /
`finished` as refs; Svelte exposes `trigger` (an action), with `isDark` / `finished` as readable stores.

### Lower-level exports

`runThemeTransition(params)` (return `SKIP_TRANSITION` when the new DOM is not ready),
`waitForThemeSync(params)`, `observeThemeClass(doc, className, onChange)`,
`supportsViewTransition(doc)`, `prefersReducedMotion(win)`, `shouldSkipTransition(doc)`,
`ThemeAnimationDirection`, `isDevEnvironment()`, `THEME_SYNC_TIMEOUT_MS`, `THEME_STORAGE_KEY`.
Mask geometry builders are exported too, for SSR pre-injection and custom animations.

## ✅ Requirements

Consumers need Node >= 18; development on this repository needs Node >= 22.13 and pnpm >= 11.
Full animation runs on Chrome / Edge 111+, Safari 18+, Firefox 144+. Everywhere else — and with
`prefers-reduced-motion: reduce` — the theme still switches, it just does not animate.

## 🛡️ CSP

The transition works by injecting one `<style>` element (mask keyframes + `@property`
registration) and animating CSS custom properties on `::view-transition-new(root)`. Under a
strict `Content-Security-Policy` that means:

- **`style-src 'unsafe-inline'`, or an existing nonce.** If any `script` / `style` node already in
  the document carries a `nonce` attribute (SSR frameworks and bundlers inject one), the library
  copies that nonce onto its own `<style>` — a nonce-based policy then needs no configuration.
- **`img-src data:`** — every mask is an inline SVG data URI referenced from `mask-image`.

If a policy blocks the style element the theme still switches, just without the mask animation.
Blocking `data:` images can leave the mask unusable for that frame, so keep `data:` allowed if
you want the reveal animation.

## 📄 License

[MIT](https://github.com/baiwumm/theme-switch-animation/blob/main/LICENSE)
