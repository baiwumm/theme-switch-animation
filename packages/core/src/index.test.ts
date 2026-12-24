import { describe, expect, it } from 'vitest'

import * as core from './index'
import type { RunThemeTransitionParams, RunThemeTransitionResult, WaitForThemeSyncOptions } from './index'

describe('core 公开导出', () => {
  it('运行时导出面完整（适配层依赖这些名字，删改需同步 react / vue / nuxt）', () => {
    expect(Object.keys(core).sort()).toEqual(
      [
        // types
        'BLADE_COUNT_DEFAULT',
        'BLUR_CIRCLE_RADIUS_RATIO',
        'BLUR_MASK_DEVIATION_FACTOR',
        'BLUR_MAX_MASK_SIZE',
        'BLUR_OPAQUE_SIGMA_FACTOR',
        'CELL_SIZE_DEFAULT',
        'MAX_ANIMATION_DURATION',
        'MAX_BLADE_COUNT',
        'MAX_CELL_SIZE',
        'MAX_SLAT_WIDTH',
        'MAX_WAVE_WIDTH',
        'MIN_BLADE_COUNT',
        'MIN_CELL_SIZE',
        'MIN_SLAT_WIDTH',
        'MIN_WAVE_WIDTH',
        'QR_GRID_CELL_PX',
        'REVEAL_VAR',
        'SLAT_WIDTH_DEFAULT',
        'SWEEP_VAR',
        'WAVE_WIDTH_DEFAULT',
        'DIAMOND_COVERAGE_FACTOR',
        'DIAMOND_MASK_IMAGE',
        'DIAMOND_REVERSE_COVERAGE_FACTOR',
        'HEXAGON_COVERAGE_FACTOR',
        'HEXAGON_MASK_IMAGE',
        'HEXAGON_REVERSE_APOTHEM_FACTOR',
        'HEXAGON_REVERSE_COVERAGE_FACTOR',
        'RECTANGLE_COVERAGE_MARGIN',
        'SOLID_RECT_MASK_IMAGE',
        'SQUARE_COVERAGE_MARGIN',
        'STAR_CIRCUMRADIUS_FACTOR',
        'STAR_INNER_RATIO',
        'STAR_MASK_IMAGE',
        'THEME_ANIMATION_DEFAULTS',
        'THEME_ANIMATION_STYLE_ID',
        'TRIANGLE_CIRCUMRADIUS_FACTOR',
        'TRIANGLE_MASK_IMAGE',
        'TRIANGLE_REVERSE_COVERAGE_FACTOR',
        'TRIANGLE_REVERSE_INRADIUS_FACTOR',
        'THEME_STORAGE_KEY',
        'ThemeAnimationDirection',
        'ThemeAnimationType',
        'isDevEnvironment',
        'resolveAnimationOptions',
        'sanitizeDuration',
        // masks
        'BLINDS_FEATHER_RATIO',
        'BLINDS_MAX_FEATHER_PX',
        'CIRCLE_MASK_IMAGE',
        'CIRCLE_SIZE_FACTOR',
        'CLOCK_SWEEP_TAIL_DEG',
        'CURTAIN_FEATHER_PX',
        'FULL_CIRCLE_DEG',
        'RIPPLE_CREST_ALPHA',
        'RIPPLE_TRAIL_COUNT',
        'SCAN_BAND_ALPHA',
        'SCAN_BAND_WIDTH_PX',
        'SCAN_FADE_WIDTH_PX',
        'SHAPE_REVERSE_FEATHER_PX',
        'getBlurCircleEndState',
        'getBlurCircleMaskGeometry',
        'getBlurCircleMaskImage',
        'getBlurCircleReverseRevealSpec',
        'getBlurCircleSolidRadius',
        'getBlindsFeatherPx',
        'getCircleMaskGeometry',
        'getCircleRevertHoleGeometry',
        'getClockSweepRevealSpec',
        'getClockSweepReverseRevealSpec',
        'getCurtainMaskSpec',
        'getCurtainRevealSpec',
        'getCurtainReverseRevealSpec',
        'getDiamondMaskGeometry',
        'getDiamondReverseRevealSpec',
        'getHexagonMaskGeometry',
        'getHexagonReverseRevealSpec',
        'getFanBladeStepDeg',
        'getFanRevealSpec',
        'getFanReverseRevealSpec',
        'getMaskGeometry',
        'getMaxRadiusToCorners',
        'getPanelReverseMaskSpec',
        'getQrGridDotRevealSpec',
        'getQrGridMaskSpec',
        'getRectangleMaskGeometry',
        'getRectangleReverseRevealSpec',
        'getRevealMaskSpec',
        'getRippleFrontExtentPx',
        'getRippleMaskSpec',
        'getRippleRevealSpec',
        'getRippleReverseRevealSpec',
        'getSquareMaskGeometry',
        'getSquareReverseRevealSpec',
        'getStarMaskGeometry',
        'getSweepMaskSpec',
        'getTriggerCenter',
        'getTriangleMaskGeometry',
        'getTriangleReverseRevealSpec',
        'isBlurAnimationType',
        'isPanelReverseAnimationType',
        'isRippleAnimationType',
        'isQrGridAnimationType',
        'isRevealAnimationType',
        'isShapeAnimationType',
        'isSweepAnimationType',
        // styles
        'DURATION_VAR',
        'EASING_VAR',
        'HOLE_RADIUS_VAR',
        'buildAnimationCSS',
        'getAnimationName',
        'injectAnimationStyle',
        'removeAnimationStyle',
        // orchestrate
        'SKIP_TRANSITION',
        'getViewportSize',
        'prefersReducedMotion',
        'runThemeTransition',
        'shouldSkipTransition',
        'supportsViewTransition',
        // uncontrolled
        'applyThemeClass',
        'hasThemeClass',
        'observeThemeClass',
        'readStoredTheme',
        'syncThemeOnMount',
        'writeStoredTheme',
        // controlled-sync
        'THEME_SYNC_TIMEOUT_MS',
        'waitForThemeSync',
      ].sort(),
    )
  })

  it('ThemeAnimationType 与常量与需求一致', () => {
    expect(core.ThemeAnimationType.CIRCLE).toBe('circle')
    expect(core.THEME_STORAGE_KEY).toBe('theme-switch-animation')
  })

  it('运行时边界的类型可从包根导入（审计 P1-04-5）', () => {
    // 只做编译期断言：type-only import 解析失败会让 tsc 报错；runtime 断言确认无值导出泄漏
    const params: RunThemeTransitionParams = { domUpdate: () => {} }
    const result: RunThemeTransitionResult = { animated: false, finished: Promise.resolve() }
    const syncOptions: WaitForThemeSyncOptions = { doc: {} as Document, darkClassName: 'dark', nextIsDark: true }
    expect([params, result, syncOptions].length).toBe(3)
  })
})
