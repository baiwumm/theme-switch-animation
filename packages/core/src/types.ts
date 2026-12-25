/**
 * 动画类型。用 `const` 对象 + `as const` 而非 TS `enum`：
 * Nuxt 自动导入扫描的是命名导出，`const` 对象对打包和 `isolatedModules` 更稳。
 */
export const ThemeAnimationType = {
  /** 以触发元素为中心的圆形扩散；`reverse` 可改为从四周向内收拢（旧 CIRCLE_REVERT 的替代） */
  CIRCLE: 'circle',
  /** 圆形模糊扩散：边缘高斯模糊的圆形蒙版（只挂新截图层，旧层完整垫底） */
  CIRCLE_BLUR: 'circle-blur',
  /** 正方形，从触发点扩散 */
  SQUARE: 'square',
  /** 菱形，从触发点扩散 */
  DIAMOND: 'diamond',
  /** 矩形（贴合视口宽高比），从触发点扩散 */
  RECTANGLE: 'rectangle',
  /** 六边形（尖顶朝上），从触发点扩散 */
  HEXAGON: 'hexagon',
  /** 三角形（顶点朝上），从触发点扩散 */
  TRIANGLE: 'triangle',
  /** 五角星（顶点朝上），从触发点扩散 */
  STAR: 'star',
  /** 百叶窗：叶片逐条揭开（属性驱动蒙版，无触发点），direction 控制叶片方向与扫开方向，slatWidth 控制叶片宽度 */
  BLINDS: 'blinds',
  /** 扫描：硬边扫开 + 前缘半透明光束（属性驱动蒙版，无触发点），direction 控制扫开方向 */
  SCAN: 'scan',
  /** 方块格子：新主题以方块格子逐格生长揭开（类似百叶窗的二维版），direction 控制生长方位 */
  QR_GRID: 'qr-grid',
  /** 水滴涟漪：圆形扩散但前缘是主波 + 衰减余波的环带，waveWidth 控制波长 */
  RIPPLE: 'ripple',
  /** 时钟扇形：新主题以触发点为轴心顺时针扫出扇形揭开（conic-gradient，角度驱动） */
  CLOCK_SWEEP: 'clock-sweep',
  /** 扇叶：bladeCount 片楔形扇叶从轴心同时旋开拼成整屏（repeating-conic-gradient） */
  FAN: 'fan',
  /** 双开门：新主题自屏幕中线向两侧对称揭开（属性驱动蒙版，无触发点） */
  CURTAIN: 'curtain',
} as const

export type ThemeAnimationType = (typeof ThemeAnimationType)[keyof typeof ThemeAnimationType]

/** 中心扩散形状类：蒙版从触发点以 0 尺寸长到覆盖视口（几何形状与 CIRCLE 同构，仅蒙版图形不同） */
export type ShapeAnimationType =
  | typeof ThemeAnimationType.CIRCLE
  | typeof ThemeAnimationType.SQUARE
  | typeof ThemeAnimationType.DIAMOND
  | typeof ThemeAnimationType.RECTANGLE
  | typeof ThemeAnimationType.HEXAGON
  | typeof ThemeAnimationType.TRIANGLE
  | typeof ThemeAnimationType.STAR

/**
 * 扫描方向，供 `direction` 选项使用（当前由 BLINDS / SCAN / QR_GRID / CURTAIN 消费，后续类型可扩展）。
 * 四向擦除类型已并入此选项（v0.2 起不再有 LTR/RTL/TTB/BTT 类型）。
 */
export const ThemeAnimationDirection = {
  LTR: 'ltr',
  RTL: 'rtl',
  TTB: 'ttb',
  BTT: 'btt',
} as const

export type ThemeAnimationDirection = (typeof ThemeAnimationDirection)[keyof typeof ThemeAnimationDirection]

export interface ThemeAnimationOptions {
  /** 动画类型，默认 `CIRCLE` */
  animationType?: ThemeAnimationType
  /** 暗色类名（单个 class token），默认 `'dark'`。含空白 / 空串回落默认；适配层在挂载时锁定 */
  darkClassName?: string
  /** 动画时长（ms），合法范围 `[0, 60000]`（超出截断到上限，非法值回落默认 750） */
  duration?: number
  /** CSS timing-function，默认 `'ease-in-out'`。非法值（或 SSR / Node 无 `CSS.supports` 环境）静默回落默认 */
  easing?: string
  /** 模糊蒙版的模糊强度（`feGaussianBlur` 的视觉强度系数），默认 `2`。仅 `CIRCLE_BLUR` 生效 */
  blurAmount?: number
  /** 扫描方向，默认 `'ltr'`。BLINDS / SCAN / QR_GRID 控制扫开方向；CURTAIN 控制开合轴（ltr/rtl 水平、ttb/btt 垂直，v1.15 起） */
  direction?: ThemeAnimationDirection
  /** 百叶窗叶片宽度（px），合法范围 `[16, 200]`，默认 `72`。仅 `BLINDS` 生效，非法值静默回落默认 */
  slatWidth?: number
  /** QR_GRID 格距（px，每格方块/圆点的最大边长与平铺周期），合法范围 `[16, 200]`，默认 `64`。仅 `QR_GRID` 生效，非法值静默回落默认 */
  cellSize?: number
  /** QR_GRID 格子形状：`'square'`（默认，双层 intersect 方块）| `'dot'`（单层平铺圆点，免 `@supports`）。非法值静默回落默认 */
  cellShape?: 'square' | 'dot'
  /** 涟漪波长（px，相邻两圈波峰间距），合法范围 `[8, 60]`，默认 `18`。仅 `RIPPLE` 生效，非法值静默回落默认 */
  waveWidth?: number
  /** 扇叶数，合法范围 `[4, 16]` 的整数，默认 `8`。仅 `FAN` 生效，非法值静默回落默认 */
  bladeCount?: number
  /**
   * 反向揭开：`false` 总是正向（默认）、`true` 总是反向、`'auto'` 切暗正向 / 切亮反向。
   * 与 `direction` 正交——`direction` 决定推进轴，`reverse` 决定从内还是从外揭开。
   * 非法值静默回落 `false`。当前 `CIRCLE` / `FAN` / `RIPPLE` / `CLOCK_SWEEP` / `CURTAIN` /
   * `SQUARE` / `RECTANGLE` / `CIRCLE_BLUR` / `DIAMOND` / `TRIANGLE` / `HEXAGON` 生效，其余类型忽略
   * （原因见 docs/animation-roadmap.md §4）。
   */
  reverse?: boolean | 'auto'
  /** 受控模式：外部暗色状态。与 `onChange` 同时提供才进入受控模式 */
  isDark?: boolean
  /** 受控模式：状态变更回调。与 `isDark` 同时提供才进入受控模式 */
  onChange?: (next: boolean) => void
}

/** 两种模式共用的动画参数（已填充默认值） */
export interface ResolvedAnimationOptions {
  animationType: ThemeAnimationType
  darkClassName: string
  duration: number
  easing: string
  blurAmount: number
  direction: ThemeAnimationDirection
  slatWidth: number
  cellSize: number
  cellShape: ThemeAnimationCellShape
  waveWidth: number
  bladeCount: number
  reverse: boolean | 'auto'
}

/** 百叶窗叶片宽度的默认值与合法区间（超出区间静默回落默认，与 blurAmount 同策略） */
export const SLAT_WIDTH_DEFAULT = 72
export const MIN_SLAT_WIDTH = 16
export const MAX_SLAT_WIDTH = 200

/** QR_GRID 格距的默认值与合法区间（同 slatWidth 的静默回落策略；区间一致，语义不同——格距是二维平铺周期） */
export const CELL_SIZE_DEFAULT = 64
export const MIN_CELL_SIZE = 16
export const MAX_CELL_SIZE = 200

/** QR_GRID 格子形状的合法字面量（非法值静默回落默认，同 direction 的逐字面量策略） */
export type ThemeAnimationCellShape = 'square' | 'dot'

/** 涟漪波长的默认值与合法区间（同 slatWidth 的静默回落策略） */
export const WAVE_WIDTH_DEFAULT = 18
export const MIN_WAVE_WIDTH = 8
export const MAX_WAVE_WIDTH = 60

/** 扇叶数的默认值与合法区间（必须是区间内的整数，非整数会让末帧扇叶接缝错位） */
export const BLADE_COUNT_DEFAULT = 8
export const MIN_BLADE_COUNT = 4
export const MAX_BLADE_COUNT = 16

/**
 * `duration` 的硬上限（ms）。两个理由（审计 P1-04-3）：
 * 1. `setTimeout` 的延迟是 32 位有符号整数，超过 2^31-1 ms 会被浏览器截断成立即触发，
 *    样式会在动画还没结束时被清理；core 与三个适配层共用这一个上限，避免各写各的。
 * 2. 主题切换动画超过一分钟已无意义，宁可截断也不要"看起来生效、实际 24 天后才清理"。
 * 超出上限按上限截断（`[0, 60000]` 闭区间），非法值（NaN / 负数 / 无穷）仍回落默认。
 */
export const MAX_ANIMATION_DURATION = 60_000

/**
 * duration 的唯一 sanitize 入口：CSS 变量与清理定时器共用它，
 * 保证两边看到的时长永远一致（否则会出现动画时长与清理时机对不上）。
 */
export function sanitizeDuration(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value < 0) return THEME_ANIMATION_DEFAULTS.duration
  return Math.min(value, MAX_ANIMATION_DURATION)
}

export const THEME_ANIMATION_DEFAULTS: Readonly<ResolvedAnimationOptions> = Object.freeze({
  animationType: ThemeAnimationType.CIRCLE,
  darkClassName: 'dark',
  duration: 750,
  easing: 'ease-in-out',
  blurAmount: 2,
  direction: ThemeAnimationDirection.LTR,
  slatWidth: SLAT_WIDTH_DEFAULT,
  cellSize: CELL_SIZE_DEFAULT,
  cellShape: 'square',
  waveWidth: WAVE_WIDTH_DEFAULT,
  bladeCount: BLADE_COUNT_DEFAULT,
  reverse: false,
})

/** 非受控模式持久化到 localStorage 的 key（v1.2：避免与 next-themes 等库的 `'theme'` 冲突） */
export const THEME_STORAGE_KEY = 'theme-switch-animation'

/** 注入 `<head>` 的临时 `<style>` 的固定 id，重复注入时先移除旧节点 */
export const THEME_ANIMATION_STYLE_ID = 'theme-switch-animation'

/**
 * 属性驱动揭开（BLINDS / SCAN）的注册自定义属性名。
 * 注册后是全局的（`@property` 无法注销），因此加 `--theme-switch-` 前缀避免撞名。
 * 放在本模块而非 styles.ts：masks.ts 构建引用它的渐变模板时不与 styles.ts 产生循环导入。
 */
export const REVEAL_VAR = '--theme-switch-reveal'

/**
 * 角度驱动揭开（CLOCK_SWEEP / FAN）的注册自定义属性名。
 * 与 `REVEAL_VAR` 分开是因为 `@property` 的 syntax 一经注册不可改（这里是 `<angle>`），
 * 复用同一个名字会和已注册成 `<length>` 的实例冲突——同名不同 syntax 在规范下是非法注册。
 */
export const SWEEP_VAR = '--theme-switch-sweep'

/** 用户传入的 `undefined` 视为未提供，回落到默认值 */
export function resolveAnimationOptions(options: ThemeAnimationOptions = {}): ResolvedAnimationOptions {
  return {
    animationType: isValidAnimationType(options.animationType) ? options.animationType : THEME_ANIMATION_DEFAULTS.animationType,
    darkClassName: isValidDarkClassName(options.darkClassName) ? options.darkClassName : THEME_ANIMATION_DEFAULTS.darkClassName,
    duration: sanitizeDuration(options.duration),
    easing: isValidEasing(options.easing) ? options.easing : THEME_ANIMATION_DEFAULTS.easing,
    blurAmount: isValidBlurAmount(options.blurAmount) ? options.blurAmount : THEME_ANIMATION_DEFAULTS.blurAmount,
    direction: isValidDirection(options.direction) ? options.direction : THEME_ANIMATION_DEFAULTS.direction,
    slatWidth: isValidSlatWidth(options.slatWidth) ? options.slatWidth : THEME_ANIMATION_DEFAULTS.slatWidth,
    cellSize: isValidCellSize(options.cellSize) ? options.cellSize : THEME_ANIMATION_DEFAULTS.cellSize,
    cellShape: isValidCellShape(options.cellShape) ? options.cellShape : THEME_ANIMATION_DEFAULTS.cellShape,
    waveWidth: isValidWaveWidth(options.waveWidth) ? options.waveWidth : THEME_ANIMATION_DEFAULTS.waveWidth,
    bladeCount: isValidBladeCount(options.bladeCount) ? options.bladeCount : THEME_ANIMATION_DEFAULTS.bladeCount,
    reverse: isValidReverse(options.reverse) ? options.reverse : THEME_ANIMATION_DEFAULTS.reverse,
  }
}

/**
 * `reverse` 的三态校验：只接受 `true` / `false` / `'auto'` 三个字面量，
 * 其余（`'yes'` / `1` / `null` / `undefined`）静默回落 `false`——与 `direction` 同策略。
 * 逐字面量比对而非 `typeof value === 'boolean' || value === 'auto'`：后者会把 `'AUTO'`
 * 这类近义串收进来当假值以外的东西处理，而反向是用户看得见的行为，宁可回落不要猜。
 */
function isValidReverse(value: boolean | 'auto' | undefined): value is boolean | 'auto' {
  return value === true || value === false || value === 'auto'
}

/**
 * `darkClassName` 必须是**单个 class token**（审计 P1-04-2）：`classList.toggle('a b')`
 * 在浏览器里直接抛 SyntaxError，观察器按 `'a b'` 比对也永远不成立。带空白 / 空串一律
 * 回落默认 `'dark'`——与其它选项"非法值静默回落默认"同一策略，不猜用户想表达哪个 token。
 * 适配层在挂载时锁定该值（运行中改它会让观察器与 toggle 指向不同 class），这里只负责把
 * 非法输入挡在入口。
 */
function isValidDarkClassName(value: string | undefined): value is string {
  return value !== undefined && value.length > 0 && !/\s/.test(value)
}

/** animationType 只接受注册的 15 个字面量，非法值静默回落默认，避免注入不存在的动画名。 */
function isValidAnimationType(value: ThemeAnimationType | undefined): value is ThemeAnimationType {
  return value !== undefined && Object.values(ThemeAnimationType).includes(value)
}

/** easing 必须是浏览器认可的 timing-function；SSR / Node 无 CSS.supports 时保守回落默认。 */
function isValidEasing(value: string | undefined): value is string {
  if (value === undefined) return false
  const css = (globalThis as { CSS?: { supports?: (property: string, value: string) => boolean } }).CSS
  return css?.supports?.('transition-timing-function', value) === true
}

/** 开发环境判定（不直接引用 `process`：core 面向浏览器，不引入 Node 类型） */
export function isDevEnvironment(): boolean {
  const proc = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process
  return proc?.env?.NODE_ENV === 'development'
}

/** blurAmount 仅在 CIRCLE_BLUR 下有意义，非法值（非正 / NaN / 无穷）静默回落默认 */
function isValidBlurAmount(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value > 0
}

/** direction 由 BLINDS / SCAN / QR_GRID / CURTAIN 消费；字面量逐一比对（不查表），非法值静默回落默认 */
function isValidDirection(value: ThemeAnimationDirection | undefined): value is ThemeAnimationDirection {
  return value === ThemeAnimationDirection.LTR || value === ThemeAnimationDirection.RTL
    || value === ThemeAnimationDirection.TTB || value === ThemeAnimationDirection.BTT
}

/** slatWidth 仅 BLINDS 消费；越界 / NaN / 无穷静默回落默认 */
function isValidSlatWidth(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value >= MIN_SLAT_WIDTH && value <= MAX_SLAT_WIDTH
}

/** cellSize 仅 QR_GRID 消费；与 slatWidth 同款越界 / NaN / 无穷静默回落 */
function isValidCellSize(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value >= MIN_CELL_SIZE && value <= MAX_CELL_SIZE
}

/** cellShape 仅 QR_GRID 消费；逐字面量比对，非法值静默回落默认（同 direction 策略，不猜近义串） */
function isValidCellShape(value: ThemeAnimationCellShape | undefined): value is ThemeAnimationCellShape {
  return value === 'square' || value === 'dot'
}

/** waveWidth 仅 RIPPLE 消费；越界 / NaN / 无穷静默回落默认 */
function isValidWaveWidth(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value >= MIN_WAVE_WIDTH && value <= MAX_WAVE_WIDTH
}

/**
 * bladeCount 仅 FAN 消费；必须是 `[MIN_BLADE_COUNT, MAX_BLADE_COUNT]`（4–16）区间内的整数——
 * 叶片周期 = 360 / bladeCount，非整数片会让末帧的 repeating 周期与 360° 不整除，接缝处留一条永不闭合的缝。
 */
function isValidBladeCount(value: number | undefined): value is number {
  return value !== undefined && Number.isInteger(value) && value >= MIN_BLADE_COUNT && value <= MAX_BLADE_COUNT
}
