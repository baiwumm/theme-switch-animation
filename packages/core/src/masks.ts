import { CELL_SIZE_DEFAULT, REVEAL_VAR, SWEEP_VAR, ThemeAnimationDirection, ThemeAnimationType } from './types'
import type { ShapeAnimationType } from './types'

export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

/** 只依赖 `getBoundingClientRect` 的最小结构类型，便于在 node 环境用普通对象做单测 */
export interface RectProvider {
  getBoundingClientRect(): { left: number; top: number; width: number; height: number }
}

/** 蒙版的起止几何，值均为可直接写进 CSS 的字符串 */
export interface MaskGeometry {
  /** `mask-image` 的值 */
  maskImage: string
  /** 起始 `mask-size` */
  startSize: string
  /** 起始 `mask-position` */
  startPosition: string
  /** 终止 `mask-size` */
  endSize: string
  /** 终止 `mask-position` */
  endPosition: string
}

/** 圆形蒙版终尺寸 = 触发点到视口最远角距离 × 2.1，留余量防角落锯齿 */
export const CIRCLE_SIZE_FACTOR = 2.1

const CIRCLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><circle cx="1" cy="1" r="1" fill="#fff"/></svg>'

/** 圆形蒙版：SVG data-URI，白色实心圆 */
export const CIRCLE_MASK_IMAGE = `url("data:image/svg+xml,${encodeURIComponent(CIRCLE_SVG)}")`

/**
 * 实心矩形蒙版：供 SQUARE 与 RECTANGLE 共用。
 * `preserveAspectRatio="none"` 让蒙版被非正方形 `mask-size` 拉伸时仍铺满整个框
 * （默认的 meet 会在非等比尺寸下留透明边）；实心填充不存在形变问题。
 */
const SOLID_RECT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2" preserveAspectRatio="none"><rect width="2" height="2" fill="#fff"/></svg>'

export const SOLID_RECT_MASK_IMAGE = `url("data:image/svg+xml,${encodeURIComponent(SOLID_RECT_SVG)}")`

/** 多边形顶点（viewBox 0 0 2 2，中心 (1,1)，外接圆半径 1）→ SVG data-URI 蒙版 */
function polygonMaskImage(points: ReadonlyArray<Point>): string {
  const polygon = points.map((p) => `${roundTo(p.x, 4)},${roundTo(p.y, 4)}`).join(' ')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><polygon points="${polygon}" fill="#fff"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/** 极坐标（角度 deg，外接圆半径 r）→ viewBox 内坐标（中心 (1,1)） */
function polar(angleDeg: number, radius: number): Point {
  const rad = (angleDeg * Math.PI) / 180
  return { x: 1 + radius * Math.cos(rad), y: 1 + radius * Math.sin(rad) }
}

/** 菱形：正方形旋转 45°，顶点钉在 viewBox 四边中点 */
export const DIAMOND_MASK_IMAGE = polygonMaskImage([
  polar(-90, 1),
  polar(0, 1),
  polar(90, 1),
  polar(180, 1),
])

/** 六边形：尖顶朝上（与 magicui 一致，起始角 -90°），外接圆半径 1 */
export const HEXAGON_MASK_IMAGE = polygonMaskImage(
  Array.from({ length: 6 }, (_, i) => polar(-90 + i * 60, 1)),
)

/** 三角形：顶点朝上等边三角形，外接圆半径 1 */
export const TRIANGLE_MASK_IMAGE = polygonMaskImage([polar(-90, 1), polar(30, 1), polar(150, 1)])

/**
 * 五角星：顶点朝上，内顶点半径比 0.42（与 magicui 一致）。
 * 内切半径（中心到内凹谷的距离）= 0.42 × 外接圆半径，这是尺寸计算的关键（见 getStarMaskGeometry）。
 */
export const STAR_INNER_RATIO = 0.42

export const STAR_MASK_IMAGE = polygonMaskImage(
  Array.from({ length: 5 }, (_, i) => {
    const outerAngle = -90 + i * 72
    return [polar(outerAngle, 1), polar(outerAngle + 36, STAR_INNER_RATIO)]
  }).flat(),
)

/**
 * 蒙版几何一律取整到整数 px：Math.hypot 的无理数会产生分数像素，
 * 而对快照层逐帧动画 mask-size / mask-position 时，分数偏移会在 GPU 栅格化
 * （尤其 Windows 分数缩放的 dpr）下暴露 1px 级接缝——表现为收起时边缘偶现"线条抖动"。
 * 覆盖余量（≥5%）远大于取整损失（≤0.5px），安全性无虞。
 */
const px = (value: number): string => `${Math.round(value)}px`

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/**
 * 因子向上舍入（ceil 到 4 位）：四舍五入可能向下舍，k 偏小会让洞半径/首帧覆盖
 * 短缺零点几个像素（实测 round4(324/724) 漏 0.01px、round2(cos30°) = 0.87 让六边形
 * 内切半径小 0.4%）；k 偏大只会让洞边界更保守，比例偏差 ≤ 1e-4 观感无差。
 */
function ceil4(k: number): number {
  return Math.ceil(k * 10000 - 1e-6) / 10000
}

/** 触发点到视口四角的最大距离（`Math.hypot`） */
export function getMaxRadiusToCorners(center: Point, viewport: Size): number {
  const { x, y } = center
  const { width, height } = viewport
  return Math.max(
    Math.hypot(x, y),
    Math.hypot(width - x, y),
    Math.hypot(x, height - y),
    Math.hypot(width - x, height - y),
  )
}

/** 触发元素中心（视口坐标）；没有触发元素时回落到视口中心 */
export function getTriggerCenter(trigger: RectProvider | null | undefined, viewport: Size): Point {
  if (!trigger) {
    return { x: viewport.width / 2, y: viewport.height / 2 }
  }
  const rect = trigger.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

/**
 * CIRCLE：蒙版从 0 长到 `2.1 × maxRadius` 的正方形，
 * `mask-position` 同步从中心点移到 `中心 - 边长 / 2`，保证圆心始终钉在触发点。
 */
export function getCircleMaskGeometry(center: Point, viewport: Size): MaskGeometry {
  const endSize = getMaxRadiusToCorners(center, viewport) * CIRCLE_SIZE_FACTOR
  return {
    maskImage: CIRCLE_MASK_IMAGE,
    startSize: '0px 0px',
    startPosition: `${px(center.x)} ${px(center.y)}`,
    endSize: `${px(endSize)} ${px(endSize)}`,
    endPosition: `${px(center.x - endSize / 2)} ${px(center.y - endSize / 2)}`,
  }
}

/** 中心扩散形状的通用收尾：尺寸 0 → 终尺寸，蒙版中心始终钉在触发点 */
function pinCenterGeometry(maskImage: string, center: Point, endSize: Size): MaskGeometry {
  return {
    maskImage,
    startSize: '0px 0px',
    startPosition: `${px(center.x)} ${px(center.y)}`,
    endSize: `${px(endSize.width)} ${px(endSize.height)}`,
    endPosition: `${px(center.x - endSize.width / 2)} ${px(center.y - endSize.height / 2)}`,
  }
}

/** 触发点到对侧半边界的最远距离（用于轴对齐形状的覆盖计算） */
function maxHalfExtent(center: Point, viewport: Size): { halfW: number; halfH: number } {
  return {
    halfW: Math.max(center.x, viewport.width - center.x),
    halfH: Math.max(center.y, viewport.height - center.y),
  }
}

/** SQUARE：轴对齐正方形，半边长盖住更远的半边界即可；5% 余量与 CIRCLE_SIZE_FACTOR 同源（防末帧缝隙） */
export const SQUARE_COVERAGE_MARGIN = 1.05

export function getSquareMaskGeometry(center: Point, viewport: Size): MaskGeometry {
  const { halfW, halfH } = maxHalfExtent(center, viewport)
  const side = Math.max(halfW, halfH) * 2 * SQUARE_COVERAGE_MARGIN
  return pinCenterGeometry(SOLID_RECT_MASK_IMAGE, center, { width: side, height: side })
}

/**
 * RECTANGLE：贴合视口宽高比的矩形（与 magicui 的 rectangle 观感一致），
 * 半宽 / 半高分别盖住对应半边界；5% 余量防末帧缝隙。
 */
export const RECTANGLE_COVERAGE_MARGIN = 1.05

export function getRectangleMaskGeometry(center: Point, viewport: Size): MaskGeometry {
  const { halfW, halfH } = maxHalfExtent(center, viewport)
  return pinCenterGeometry(SOLID_RECT_MASK_IMAGE, center, {
    width: halfW * 2 * RECTANGLE_COVERAGE_MARGIN,
    height: halfH * 2 * RECTANGLE_COVERAGE_MARGIN,
  })
}

/**
 * DIAMOND：内切半径 = 外接圆半径 × √2/2（顶点钉在边中点的正方形）。
 * 要让内切半径盖住视口最远角，外接圆半径 ≥ maxRadius × √2；再留 5% 余量。
 */
export const DIAMOND_COVERAGE_FACTOR = Math.SQRT2 * SQUARE_COVERAGE_MARGIN

export function getDiamondMaskGeometry(center: Point, viewport: Size): MaskGeometry {
  const side = getMaxRadiusToCorners(center, viewport) * DIAMOND_COVERAGE_FACTOR * 2
  return pinCenterGeometry(DIAMOND_MASK_IMAGE, center, { width: side, height: side })
}

/** HEXAGON：尖顶朝上六边形，内切半径（边心距）= 外接圆半径 × cos(30°)；√2 因子已充分覆盖（≥ maxRadius × 1.22） */
export const HEXAGON_COVERAGE_FACTOR = Math.SQRT2 * SQUARE_COVERAGE_MARGIN

export function getHexagonMaskGeometry(center: Point, viewport: Size): MaskGeometry {
  const side = getMaxRadiusToCorners(center, viewport) * HEXAGON_COVERAGE_FACTOR * 2
  return pinCenterGeometry(HEXAGON_MASK_IMAGE, center, { width: side, height: side })
}

/**
 * TRIANGLE：顶点朝上等边三角形，内切半径 = 外接圆半径 / 2，
 * 故外接圆半径取 2.2 × maxRadius（内切半径 1.1 × maxRadius，自带 10% 余量，与 magicui 一致）。
 */
export const TRIANGLE_CIRCUMRADIUS_FACTOR = 2.2

export function getTriangleMaskGeometry(center: Point, viewport: Size): MaskGeometry {
  const side = getMaxRadiusToCorners(center, viewport) * TRIANGLE_CIRCUMRADIUS_FACTOR * 2
  return pinCenterGeometry(TRIANGLE_MASK_IMAGE, center, { width: side, height: side })
}

/**
 * STAR：五角星的内凹谷半径 = STAR_INNER_RATIO × 外接圆半径——凹谷方向是覆盖的最差方向，
 * 必须让内切半径 ≥ maxRadius，故外接圆半径取 maxRadius / 0.42 × 1.05 ≈ 2.5 × maxRadius。
 * 这是有意偏离 magicui 的地方：它的外接圆只有 1.45 × maxRadius，凹谷盖不住视口角落，
 * 末帧四角会透出旧主题（clip-path 随转场组销毁所以它可接受）；我们的 mask 在样式移除前
 * 持续生效（fill both），必须保证完全覆盖。
 */
export const STAR_CIRCUMRADIUS_FACTOR = 2.5

export function getStarMaskGeometry(center: Point, viewport: Size): MaskGeometry {
  const side = getMaxRadiusToCorners(center, viewport) * STAR_CIRCUMRADIUS_FACTOR * 2
  return pinCenterGeometry(STAR_MASK_IMAGE, center, { width: side, height: side })
}

/**
 * 圆形收起方向的"反向蒙版（洞）"参数：由 `CIRCLE` + `reverse` 消费
 * （0.4.0 前的 `CIRCLE_REVERT` 类型已移除，函数名沿用）。
 * 蒙版改挂 `::view-transition-new(root)`（层序回到 UA 默认，不再需要 z-index 置顶旧层），
 * 用"圆内透明、圆外不透明"的洞露出下面的旧主题，视觉上与"旧层圆形蒙版"等价
 * （逐像素等价性实测见 git 历史提交 8eec036 / 72b6f37；原报告文件已随 docs 精简移出工作树）。
 * 洞的圆心恒在触发点，起始半径 = CIRCLE 终尺寸的一半（保证初始整屏都是旧主题）。
 */
export interface CircleHoleGeometry {
  /** 洞心 x（视口坐标，直接写进 radial-gradient，不做像素对齐） */
  cx: number
  /** 洞心 y */
  cy: number
  /** 起始半径 px（动画结束收缩到 0） */
  startRadius: number
}

export function getCircleRevertHoleGeometry(center: Point, viewport: Size): CircleHoleGeometry {
  return {
    cx: roundTo(center.x, 2),
    cy: roundTo(center.y, 2),
    startRadius: (getMaxRadiusToCorners(center, viewport) * CIRCLE_SIZE_FACTOR) / 2,
  }
}

/**
 * CIRCLE_BLUR：`feGaussianBlur` 烘焙进 SVG 蒙版本身（而非 CSS filter，Safari 兼容性同其余类型）。
 * viewBox -50..50、圆 r=25 与参考实现（magicui 系 useBlurCircleTheme）一致；模糊强度按
 * BLUR_MASK_DEVIATION_FACTOR 放大后作为 stdDeviation 写进 data-URI，随蒙版缩放。
 * 蒙版只挂新截图层（旧层完整垫底），否则蒙版外露出的是已翻转的实时页面——主题会瞬间全变。
 */
export const BLUR_MASK_DEVIATION_FACTOR = 1.2

/** 模糊圆 SVG 的视图边长（viewBox="-50 -50 100 100"）与名义圆半径，供终尺寸与像素模型共用 */
export const BLUR_MASK_VIEWBOX_SIZE = 100
export const BLUR_MASK_CIRCLE_RADIUS = 25

// 视口变化不会改变 blur 蒙版本身，但调用方可能传入大量不同 blurAmount；限制 LRU
// 上限，避免模块级 Map 在长时间运行或反复调参时无界增长。
const BLUR_MASK_CACHE_LIMIT = 64
const blurMaskCache = new Map<string, string>()

/** 按已算好的像素 σ（视图单位）构建蒙版 data-URI；正向/反向与有效模糊降级共用同一缓存 */
function getBlurCircleMaskImageForDeviation(stdDeviation: number): string {
  const cacheKey = String(stdDeviation)
  const cached = blurMaskCache.get(cacheKey)
  if (cached !== undefined) {
    // Map 插入序即 LRU 顺序：命中后移到尾部，淘汰时删最久未使用项。
    blurMaskCache.delete(cacheKey)
    blurMaskCache.set(cacheKey, cached)
    return cached
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 ${BLUR_MASK_VIEWBOX_SIZE} ${BLUR_MASK_VIEWBOX_SIZE}">` +
    `<defs><filter id="b"><feGaussianBlur stdDeviation="${stdDeviation}"/></filter></defs>` +
    `<circle cx="0" cy="0" r="${BLUR_MASK_CIRCLE_RADIUS}" fill="#fff" filter="url(#b)"/></svg>`
  const maskImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  blurMaskCache.set(cacheKey, maskImage)
  if (blurMaskCache.size > BLUR_MASK_CACHE_LIMIT) {
    const oldestKey = blurMaskCache.keys().next().value
    if (oldestKey !== undefined) blurMaskCache.delete(oldestKey)
  }
  return maskImage
}

export function getBlurCircleMaskImage(blurAmount: number): string {
  const stdDeviation = roundTo(blurAmount * BLUR_MASK_DEVIATION_FACTOR, 2)
  return getBlurCircleMaskImageForDeviation(stdDeviation)
}

/**
 * 模糊圆终尺寸的覆盖模型（审计 P0-01，替代旧 `min(8000, max(4×(长边+200), 2.5×maxRadius))`）。
 *
 * 为什么旧公式欠覆盖：viewBox 100、r=25 → 名义圆半径只有 `endSize / 4`，而高斯模糊的 50%
 * 等值面就在名义圆边。旧公式按"长边 + 200"推名义半径，角触发点下名义半径刚够到最远角，
 * 圆边本身 alpha ≈ 0.5，四角必然漏旧层（实测 800×600 角落 minAlpha≈0.48、1920×1080 ≈0.13）。
 *
 * 实心核半径（像素）：`R_core = endSize × (25 - 3σ) / 100`，其中 `σ = stdDeviation`（视图单位）。
 * 3σ 是保守下限：alpha 达到 255 需要的距离实测在 2.6σ～2.9σ（blur 0.5→2.75σ、blur 2→2.6σ、
 * blur 5→2.86σ），取 3 再外加 2px 硬余量，避免"算出来刚好到、栅格化后差 1/255"。
 *
 * 8000 cap 与覆盖冲突的处理（不静默截断）：
 * - 常规场景仍保留旧观感下限 `4 × (长边+200)`（上限 8000），终尺寸取它与覆盖尺寸的较大者；
 * - 覆盖所需尺寸超过 `BLUR_MAX_MASK_SIZE`（16384）时，先降有效 blur 强度、把模糊边宽压到
 *   cap 内仍能留下实心核的程度；若连 blur=0（纯圆）都放不下（仅视口对角半径 > 4096px 的
 *   极端角落触发），才突破尺寸上限——覆盖是硬约束，尺寸上限只是性能目标。
 */
export const BLUR_MAX_MASK_SIZE = 16384

/** 实心核余量：最远角之外再多留的像素，防止整数舍入把角点推回模糊边 */
const BLUR_COVER_MARGIN_PX = 2

/** 终尺寸模型里的 σ 倍数：保证 8bit alpha 量化后为 255（实测最大需求 ≈2.86σ） */
export const BLUR_OPAQUE_SIGMA_FACTOR = 3

/** 名义圆半径占蒙版边长的比例（viewBox 100、r=25） */
export const BLUR_CIRCLE_RADIUS_RATIO = BLUR_MASK_CIRCLE_RADIUS / BLUR_MASK_VIEWBOX_SIZE

/** 给定终尺寸与 stdDeviation，蒙版的不透明实心核半径（px） */
export function getBlurCircleSolidRadius(endSize: number, stdDeviation: number): number {
  return (endSize * (BLUR_MASK_CIRCLE_RADIUS - BLUR_OPAQUE_SIGMA_FACTOR * stdDeviation)) / BLUR_MASK_VIEWBOX_SIZE
}

export interface BlurCircleEndState {
  endSize: number
  stdDeviation: number
  maskImage: string
}

/**
 * 正向与反向共用：算出末帧的终尺寸与有效模糊强度。
 * 反向羽化直接取这里的像素 σ（`stdDeviation × endSize / 100`），保证两处不漂移。
 */
export function getBlurCircleEndState(center: Point, viewport: Size, blurAmount: number): BlurCircleEndState {
  const stdRequested = roundTo(blurAmount * BLUR_MASK_DEVIATION_FACTOR, 2)
  const maxRadius = getMaxRadiusToCorners(center, viewport)
  const requiredRadius = maxRadius + BLUR_COVER_MARGIN_PX
  const solidFraction = BLUR_CIRCLE_RADIUS_RATIO - (BLUR_OPAQUE_SIGMA_FACTOR * stdRequested) / BLUR_MASK_VIEWBOX_SIZE

  let endSize: number
  let stdDeviation: number

  if (solidFraction > 0) {
    const sizeForFullBlur = requiredRadius / solidFraction
    const legacyFloor = Math.min((Math.max(viewport.width, viewport.height) + 200) * 4, 8000)
    const desired = Math.max(sizeForFullBlur, legacyFloor)
    if (desired <= BLUR_MAX_MASK_SIZE) {
      // 向上取整到整数，且取偶数以保持 mask-position = center − size/2 不出现半像素偏移
      endSize = Math.ceil(desired / 2) * 2
      stdDeviation = stdRequested
    } else {
      // cap 冲突：优先降模糊强度保尺寸上限（末帧全实心优先于模糊观感）
      endSize = BLUR_MAX_MASK_SIZE
      const maxStdForCap =
        (BLUR_MASK_CIRCLE_RADIUS - (requiredRadius * BLUR_MASK_VIEWBOX_SIZE) / endSize) / BLUR_OPAQUE_SIGMA_FACTOR
      if (maxStdForCap > 0) {
        stdDeviation = Math.max(0, Math.floor(Math.min(stdRequested, maxStdForCap) * 100) / 100)
      } else {
        // 连不模糊纯圆的名义半径都够不到最远角（maxRadius 超过 cap × 25%）：突破尺寸上限，
        // 绝不在 cap 处截断成欠覆盖。仅出现在对角半径 > 4096px 的极端角落触发。
        stdDeviation = 0
        endSize = Math.ceil(requiredRadius / BLUR_CIRCLE_RADIUS_RATIO / 2) * 2
      }
    }
  } else {
    // 模糊太强（名义圆内已不存在 3σ 实心核）：退化为不模糊的纯圆，仍保证末帧覆盖
    stdDeviation = 0
    endSize = Math.ceil(requiredRadius / BLUR_CIRCLE_RADIUS_RATIO / 2) * 2
  }

  return { endSize, stdDeviation, maskImage: getBlurCircleMaskImageForDeviation(stdDeviation) }
}

export function getBlurCircleMaskGeometry(center: Point, viewport: Size, blurAmount: number): MaskGeometry {
  const { endSize, maskImage } = getBlurCircleEndState(center, viewport, blurAmount)
  return pinCenterGeometry(maskImage, center, { width: endSize, height: endSize })
}

/**
 * CIRCLE_BLUR 反向：模糊边界的径向洞从全屏收拢到 0，机制同 `CIRCLE` reverse 的洞式
 * （新层挂洞、盒子静止），差别在羽化——洞边不是 ±0.5px 的防锯齿斜坡，
 * 而是模拟正向 feGaussianBlur 观感的宽羽化。
 *
 * 羽化半宽取正向模糊边的像素 σ（`σ = 有效 stdDeviation × 终尺寸 / 100`，viewBox 100 单位、
 * stdDeviation 随蒙版缩放），与正向几何共用 `getBlurCircleEndState`（含 cap 降级后的有效模糊值），
 * 让收拢时的软边宽度与正向扩散时的模糊边一致。
 *
 * 端值是 RIPPLE 反向已踩过的雷，不照抄任何正向余量：
 * - `from = maxRadius + 羽化`：首帧全透明段（v − 羽化以内）恰好盖住视口最远角。
 *   正向那个 4×(长边+200) 的终尺寸是给 mask-size 留的覆盖余量，照抄成起点只会空转。
 * - `to = −羽化`：主斜坡的中点归零时中心 α 仍 < 1（RIPPLE 反向"收到 0 留半透明点"的同款问题，
 *   软边越宽越明显），终值要**过冲一整段羽化宽**，让 #000 段从 0 起盖满全屏。
 */
export function getBlurCircleReverseRevealSpec(center: Point, viewport: Size, blurAmount: number): RevealMaskSpec {
  const maxRadius = getMaxRadiusToCorners(center, viewport)
  const { endSize, stdDeviation } = getBlurCircleEndState(center, viewport, blurAmount)
  const feather = roundTo((stdDeviation * endSize) / BLUR_MASK_VIEWBOX_SIZE, 2)
  const v = `var(${REVEAL_VAR})`
  return {
    from: roundTo(maxRadius + feather, 2),
    to: -feather,
    maskImage:
      `radial-gradient(circle at ${roundTo(center.x, 2)}px ${roundTo(center.y, 2)}px,` +
      ` transparent calc(${v} - ${feather}px), #000 calc(${v} + ${feather}px))`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
  }
}

/**
 * 属性驱动揭开（BLINDS / SCAN / CURTAIN）：蒙版盒子完全静止（不动画 mask-size / mask-position），
 * 只有注册属性 `REVEAL_VAR` 在动——渐变蒙版引用该属性，属性每帧变化时渐变重新解析。
 * 与 `CIRCLE + reverse` 的"洞"（buildHoleAnimationCSS）同一机制，CSS 生成见 styles.ts。
 * 旧截图层完整垫底、新层挂蒙版。消费 center 的成员是 RIPPLE 与角度族——它们的圆心得
 * 写进渐变串（见 getRippleRevealSpec / getClockSweepRevealSpec）；BLINDS / SCAN / CURTAIN
 * 无触发点、不消费 center。
 */
export interface RevealMaskSpec {
  /** 注册属性的起始值 / 终止值（px），写进 keyframes 的 from / to */
  from: number
  to: number
  /** `mask-image`：引用 `REVEAL_VAR` 的渐变模板 */
  maskImage: string
  /** `mask-size`：BLINDS 按叶片尺寸平铺，SCAN 单层满铺 */
  maskSize: string
  /** BLINDS 叶片平铺 `repeat`；SCAN 单层 `no-repeat`。多层蒙版（CURTAIN 反向）写逗号列表，层数与 maskImage 对齐 */
  maskRepeat: string
  /**
   * 动画量的注册属性名；缺省 = `REVEAL_VAR`。CLOCK_SWEEP / FAN 传 `SWEEP_VAR`，
   * 因为 `@property` 的 syntax 一经注册不可改，`<angle>` 必须另起一名。
   */
  varName?: string
  /** 动画量的单位，决定 `@property` 的 syntax 与 keyframes 的值后缀；缺省 `'px'`（`<length>`） */
  unit?: 'px' | 'deg'
}

/** BLINDS / SCAN 共用的方向参数表：渐变角 = 扫开方向（90deg 向右 / 270deg 向左 / 180deg 向下 / 0deg 向上） */
const REVEAL_DIRECTION: Record<ThemeAnimationDirection, { angle: number; axis: 'x' | 'y' }> = {
  [ThemeAnimationDirection.LTR]: { angle: 90, axis: 'x' },
  [ThemeAnimationDirection.RTL]: { angle: 270, axis: 'x' },
  [ThemeAnimationDirection.TTB]: { angle: 180, axis: 'y' },
  [ThemeAnimationDirection.BTT]: { angle: 0, axis: 'y' },
}

/** BLINDS 软边宽度 = 叶片宽 × 此比例（与 beui 的 72/20 同比例），上限 BLINDS_MAX_FEATHER_PX */
export const BLINDS_FEATHER_RATIO = 0.28
export const BLINDS_MAX_FEATHER_PX = 20

export function getBlindsFeatherPx(slatWidth: number): number {
  return Math.min(BLINDS_MAX_FEATHER_PX, Math.round(slatWidth * BLINDS_FEATHER_RATIO))
}

/**
 * BLINDS：视口被尺寸 `slatWidth` 的叶片平铺，每根叶片的不透明部分从 0 长到全宽。
 * from = -feather：渐变的 `#000` 段整体落在叶片左侧之外，起始帧整屏透出旧主题；
 * to = slatWidth：`#000` 段盖满整个叶片，末帧完全揭开。软边超出叶片的部分被平铺边界裁掉，
 * 形成"相邻叶片硬边相接"的百叶窗观感（与 beui 一致）。
 */
export function getBlindsRevealSpec(direction: ThemeAnimationDirection, slatWidth: number): RevealMaskSpec {
  const { angle, axis } = REVEAL_DIRECTION[direction]
  const feather = getBlindsFeatherPx(slatWidth)
  const v = `var(${REVEAL_VAR})`
  return {
    from: -feather,
    to: slatWidth,
    maskImage: `linear-gradient(${angle}deg, #000 0 ${v}, transparent calc(${v} + ${feather}px))`,
    maskSize: axis === 'x' ? `${slatWidth}px 100%` : `100% ${slatWidth}px`,
    maskRepeat: 'repeat',
  }
}

/** SCAN 前缘光束带：实心段之后的半透明"扫描光"宽度与透明度 */
export const SCAN_BAND_WIDTH_PX = 12
export const SCAN_BAND_ALPHA = 0.4
/** 光束带后端的渐隐尾巴宽度 */
export const SCAN_FADE_WIDTH_PX = 4

/**
 * SCAN：单层满铺蒙版，揭开前缘带一条半透明光束——硬边实心段 + 平坦半透明带 + 渐隐尾。
 * to = 推进轴全长 + 光束总宽：实心段末帧盖满视口，光束整体扫出画面（与 CIRCLE 的
 * 覆盖余量同哲学：蒙版在样式移除前持续生效，末帧必须完全覆盖）。
 */
export function getScanRevealSpec(direction: ThemeAnimationDirection, viewport: Size): RevealMaskSpec {
  const { angle, axis } = REVEAL_DIRECTION[direction]
  const extent = axis === 'x' ? viewport.width : viewport.height
  const v = `var(${REVEAL_VAR})`
  return {
    from: 0,
    to: extent + SCAN_BAND_WIDTH_PX + SCAN_FADE_WIDTH_PX,
    maskImage:
      `linear-gradient(${angle}deg, #000 0 calc(${v} - ${SCAN_BAND_WIDTH_PX}px),` +
      ` rgba(0, 0, 0, ${SCAN_BAND_ALPHA}) calc(${v} - ${SCAN_BAND_WIDTH_PX}px),` +
      ` rgba(0, 0, 0, ${SCAN_BAND_ALPHA}) calc(${v} - ${SCAN_FADE_WIDTH_PX}px),` +
      ` transparent ${v})`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
  }
}

/**
 * CURTAIN 双开门：新主题自屏幕中线向两侧对称揭开。主层与 QR_GRID 的垂直轴层共用
 * `centerBandGradient` 对称带构造器（轴由 `direction` 决定，v1.15 前固定水平），只有一层。
 *
 * **direction 映射开合轴**（v1.15）：`ltr` / `rtl` → 水平轴（90deg，左右开，观感一致——
 * 中线对称没有左右之分）；`ttb` / `btt` → 垂直轴（180deg，上下开，垂直幕布）。默认 `ltr`
 * 下输出与 v1.14 逐字节一致。
 *
 * 起始帧（reveal = 0）实心段宽度为 0，但两侧各留一条 `CURTAIN_FEATHER_PX` 的软边——表现为
 * 中缝先透出一道光、再向两边推开，这是幕布观感的一部分（同 RIPPLE 起始帧的中心淡纹）。
 * 末帧要把两条软边都推出画面，故 `to = 开合轴全长 + 2 × 软边`。
 */
export const CURTAIN_FEATHER_PX = 24

export function getCurtainRevealSpec(viewport: Size, direction: ThemeAnimationDirection = ThemeAnimationDirection.LTR): RevealMaskSpec {
  const f = CURTAIN_FEATHER_PX
  const vertical = REVEAL_DIRECTION[direction].axis === 'y'
  return {
    from: 0,
    to: (vertical ? viewport.height : viewport.width) + 2 * f,
    maskImage: centerBandGradient(vertical ? 180 : 90, f),
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
  }
}

/**
 * CURTAIN 反向：两扇幕布从屏幕边缘向中线合拢，新主题随之从边缘显出。轴随 `direction`：
 * 水平轴 = 左板 90deg + 右板 270deg，垂直轴 = 上板 180deg + 下板 0deg（软边都朝内）。
 *
 * **不能靠"把正向串取补"实现**——正向是一条居中透明带的补集，那条带被钉在 50%、
 * 无论把 `r` 收到多负都消不掉（实测 40 全透 + 150 半透，过冲与"单渐变两侧板"两种改法都只减小不消除）。
 *
 * 可用的构造是**两层 + 默认 `add`（取最大 alpha）**：两板在中央重叠时取最大值而不是相互抵消，
 * 所以末帧必然全实。两端各留一个软边宽度：`from = -软边` 让首帧两板整体在屏幕外（全隐），
 * `to = 半轴长 + 软边` 让两板都越过中线（全覆盖）。探针实测首帧 6400/6400 全隐、
 * 末帧 0 残留、推进近似线性（水平轴；垂直轴构造全等，仅轴与长度不同）。
 */
export function getCurtainReverseRevealSpec(
  viewport: Size,
  direction: ThemeAnimationDirection = ThemeAnimationDirection.LTR,
): RevealMaskSpec {
  const v = `var(${REVEAL_VAR})`
  const f = CURTAIN_FEATHER_PX
  const vertical = REVEAL_DIRECTION[direction].axis === 'y'
  const [leadAngle, trailAngle] = vertical ? [180, 0] : [90, 270]
  const layerLead = `linear-gradient(${leadAngle}deg, #000 0 ${v}, transparent calc(${v} + ${f}px))`
  const layerTrail = `linear-gradient(${trailAngle}deg, #000 0 ${v}, transparent calc(${v} + ${f}px))`
  return {
    from: -f,
    to: (vertical ? viewport.height : viewport.width) / 2 + f,
    maskImage: `${layerLead}, ${layerTrail}`,
    maskSize: '100% 100%, 100% 100%',
    maskRepeat: 'no-repeat, no-repeat',
  }
}

/**
 * CURTAIN 的分发：reverse 位在"中线对称推开"与"两板向中线合拢"之间切换，axis 随 direction。
 * （SQUARE / RECTANGLE / CIRCLE_BLUR 的反向构造在各自函数上，由 orchestrate 直接分流。）
 */
export function getCurtainMaskSpec(
  viewport: Size,
  direction: ThemeAnimationDirection = ThemeAnimationDirection.LTR,
  reverse = false,
): RevealMaskSpec {
  return reverse ? getCurtainReverseRevealSpec(viewport, direction) : getCurtainRevealSpec(viewport, direction)
}

/**
 * 形状反向（SQUARE / RECTANGLE 四块边缘板构造）的软边宽度（px）。
 * 与 `CURTAIN_FEATHER_PX` 同值但语义独立：一个是幕布、一个是洞边界斜坡，
 * 分开定义防止将来调一个带动另一个。
 */
export const SHAPE_REVERSE_FEATHER_PX = 24

/**
 * 形状反向（SQUARE / RECTANGLE）共用的构造：四块边缘板 `add`（默认合成，免 `@supports`），
 * 新层中心掏一个「触发点 ± 半宽」的洞，洞随 `REVEAL_VAR` 从盖满视口收到 0——
 * 观感即正向"形状从触发点长大"的镜像（同 `CIRCLE` reverse 的洞式，只是洞是矩形轮廓）。
 *
 * **不走「反色 SVG / 收 mask-size」**：那是 roadmap §4 封掉的设备像素对齐抖动病根；
 * 这里蒙版盒子完全静止，逐帧只有注册属性在动（与 CURTAIN 反向同路数）。
 *
 * 端值推导（探针实测前的数学基线，两端值是历史雷区、不许照抄任何正向余量）：
 * - `from = max(halfW, halfH) + 软边`：每块板的斜坡外端恰好落在（或越过）视口外
 *   （左板斜坡外端 = cx − V0×kx + f ≤ cx − halfW ≤ 0），首帧四板全透明、新层全隐。
 *   不取正向 SQUARE 的 1.05 覆盖余量——那是"末帧盖满"的余量，反向的末帧覆盖
 *   由 `to = 0` 时相邻板实心段相接、`add` 取最大值保证，多留只会空转。
 * - `to = 0`：左板实心 [0, cx]、右板实心 [cx, W]，相接处的两条斜坡重叠取 max = 1，零残留。
 */
function panelReverseRevealSpec(
  center: Point,
  viewport: Size,
  /** 洞半宽沿两轴的缩放因子：SQUARE 恒 1（洞保持正方形），RECTANGLE 按轴归一（洞保持视口比例） */
  kx: number,
  ky: number,
): RevealMaskSpec {
  const { halfW, halfH } = maxHalfExtent(center, viewport)
  const f = SHAPE_REVERSE_FEATHER_PX
  const v = `var(${REVEAL_VAR})`
  /** 洞边界（触发点偏移烘进 px 常量，k = 1 时省略归一因子） */
  const term = (extent: number, k: number): string =>
    k === 1 ? `${roundTo(extent, 2)}px - ${v}` : `${roundTo(extent, 2)}px - ${v} * ${ceil4(k)}`
  const layer = (angle: number, extent: number, k: number): string =>
    `linear-gradient(${angle}deg, #000 0 calc(${term(extent, k)}), transparent calc(${term(extent, k)} + ${f}px))`
  return {
    from: Math.max(halfW, halfH) + f,
    to: 0,
    maskImage: [
      layer(90, roundTo(center.x, 2), kx),
      layer(270, roundTo(viewport.width - center.x, 2), kx),
      layer(180, roundTo(center.y, 2), ky),
      layer(0, roundTo(viewport.height - center.y, 2), ky),
    ].join(', '),
    maskSize: '100% 100%, 100% 100%, 100% 100%, 100% 100%',
    maskRepeat: 'no-repeat, no-repeat, no-repeat, no-repeat',
  }
}

/**
 * SQUARE 反向：洞是正方形（半宽 = 半高 = v，两轴不归一），
 * `from = max(halfW, halfH) + 软边` 时两轴都满足首帧覆盖（V0 ≥ 各轴 half + f）。
 */
export function getSquareReverseRevealSpec(center: Point, viewport: Size): RevealMaskSpec {
  return panelReverseRevealSpec(center, viewport, 1, 1)
}

/**
 * RECTANGLE 反向：洞保持视口宽高比——身份轴就在这，若两轴共用同一个 v，
 * 洞会退化成正方形、观感与 SQUARE reverse 撞车。
 * 归一因子把「半宽 + 软边」整体归到基准 V0 上（kx = (halfW+f)/V0），
 * 保证首帧斜坡外端 = cx − halfW ≤ 0 依旧精确成立（软边不能留在因子外，否则 k < 1 的轴漏一条淡边）。
 */
export function getRectangleReverseRevealSpec(center: Point, viewport: Size): RevealMaskSpec {
  const { halfW, halfH } = maxHalfExtent(center, viewport)
  const base = Math.max(halfW, halfH) + SHAPE_REVERSE_FEATHER_PX
  return panelReverseRevealSpec(
    center,
    viewport,
    (halfW + SHAPE_REVERSE_FEATHER_PX) / base,
    (halfH + SHAPE_REVERSE_FEATHER_PX) / base,
  )
}

/** SQUARE / RECTANGLE：反向走四板构造的类型守卫（其余形状族仍未接入，见 roadmap §4） */
export function isPanelReverseAnimationType(type: ThemeAnimationType): boolean {
  return type === ThemeAnimationType.SQUARE || type === ThemeAnimationType.RECTANGLE
}

/** 形状反向分发；仅接受 isPanelReverseAnimationType 命中的类型 */
export function getPanelReverseMaskSpec(
  type: ThemeAnimationType,
  center: Point,
  viewport: Size,
): RevealMaskSpec {
  return type === ThemeAnimationType.RECTANGLE
    ? getRectangleReverseRevealSpec(center, viewport)
    : getSquareReverseRevealSpec(center, viewport)
}

/**
 * DIAMOND 反向（P3-10）：菱形洞从视口四边向触发点收拢。菱形 |dx| + |dy| < v 等价于两条
 * 对角条带的**交集**：|(dx + dy)| < v ∩ |(dx − dy)| < v（max(|dx+dy|, |dx−dy|) = |dx|+|dy|）。
 * 每条对角条带 = 「透明芯 + 两端实心」的洞式条带，默认 `add` 合成下透明区 = 两芯的交集 =
 * 菱形洞——**不是 intersect**（那是两芯的并集 = 八角星，P3-9 同款构造病），也**不需要
 * `@supports`**（add 是默认合成；roadmap 原猜的 intersect + 门控被预检证伪后修正）。
 *
 * 几何常量（烘进 stop 的 px）：线性渐变线过视口中心、长 L = (宽 + 高) × √2/2（45°/135° 同长），
 * 点 p 的渐变位置 = (p − 视口中心)·u + L/2（u = 渐变方向单位向量，135° 指向右下、45° 指向右上）。
 * 条带中心钉在触发点的投影：S = L/2 + (触发点 − 视口中心)·u。
 * v0 = 四角 (|dx| + |dy|)/√2 的最大值——菱形洞盖住视口的充要条件
 * （max(|dx+dy|, |dx−dy|)/√2 = (|dx|+|dy|)/√2，轴对齐情形的恒等式）。
 * from = 1.05 × v0（同 SQUARE_COVERAGE_MARGIN 口径，防首帧角落漏光）、to = 0。
 * 羽化宽度随 v 收窄到 0（`min(v/2, 0.5px)`），而不是固定 ±0.5px：后者在 v=0 时
 * 会让透明芯的两个 stop 交叉，CSS 单调化后仍留下一条亚像素 dip 线。现在 v=0 时
 * 四个 stop 全部重合，透明芯退化为零宽，末帧不会在触发点留下旧主题像素。
 */
export const DIAMOND_REVERSE_COVERAGE_FACTOR = 1.05

export function getDiamondReverseRevealSpec(center: Point, viewport: Size): RevealMaskSpec {
  const r2 = Math.SQRT1_2
  const v0 =
    Math.max(
      Math.abs(center.x) + Math.abs(center.y),
      Math.abs(viewport.width - center.x) + Math.abs(center.y),
      Math.abs(center.x) + Math.abs(viewport.height - center.y),
      Math.abs(viewport.width - center.x) + Math.abs(viewport.height - center.y),
    ) * r2
  const from = roundTo(v0 * DIAMOND_REVERSE_COVERAGE_FACTOR, 2)
  const lineHalf = roundTo(((viewport.width + viewport.height) * r2) / 2, 2)
  const v = `var(${REVEAL_VAR})`
  const feather = `min(calc(${v} * 0.5), 0.5px)`
  const strip = (angle: number): string => {
    const ux = Math.sin((angle * Math.PI) / 180)
    const uy = -Math.cos((angle * Math.PI) / 180)
    const s = roundTo(lineHalf + (center.x - viewport.width / 2) * ux + (center.y - viewport.height / 2) * uy, 2)
    return (
      `linear-gradient(${angle}deg, #000 0 calc(${s}px - ${v} - ${feather}),` +
      ` transparent calc(${s}px - ${v} + ${feather}) calc(${s}px + ${v} - ${feather}),` +
      ` #000 calc(${s}px + ${v} + ${feather}))`
    )
  }
  return {
    from,
    to: 0,
    maskImage: `${strip(135)}, ${strip(45)}`,
    maskSize: '100% 100%, 100% 100%',
    maskRepeat: 'no-repeat, no-repeat',
  }
}

/**
 * TRIANGLE 反向（P3-11）：顶点朝上的等边三角形洞从视口三边向触发点收拢。
 * 与 DIAMOND reverse 同一构造类——洞是凸多边形 = 若干半平面的交集：每层
 * `linear-gradient(<A>deg)` 沿一条边的**内法向**（CSS 角度，0deg 朝上）铺「边界靠视口外
 * 一侧 #000、靠洞内一侧 transparent」的半平面，默认 `add` 合成下透明区取交集即三角形
 * （免 `@supports` / `mask-composite`，同 DIAMOND / CURTAIN 反向的路数）。
 *
 * 轴取 0° / 120° / 240°：三条内法向正好对应顶点朝上等边三角形的三条边（顶点极角
 * −90 / 30 / 150，与正向 `TRIANGLE_MASK_IMAGE` 朝向一致），且三者之和为零向量——
 * v→0 时三条透明半平面的交集因此为空；羽化宽度也随 v 收窄到 0，避免固定斜坡在
 * 触发点交叉出残影（末帧像素取证见 requirements §10 的 reverse 终帧修正记录）。
 *
 * 几何常量（烘进 stop 的 px）：渐变线过视口中心、长 L = |W·sinA| + |H·cosA|，点 p 的渐变
 * 位置 = L/2 + (p − 视口中心)·u（u = (sinA, −cosA)）；层边界钉在触发点沿 −u 侧推内切半径
 * a = v/2 处（等边三角形内切半径 = 外接圆的一半，与正向 `TRIANGLE_CIRCUMRADIUS_FACTOR`
 * 的 2 倍关系同源）。羽化宽度取 `min(v×k/2, 0.5px)`，不用 `SHAPE_REVERSE_FEATHER_PX`
 * （24px 软边在 120° 顶点处会互相吃掉，且与 DIAMOND 观感不一致）。
 *
 * from 推导（最容易写错的地方，预检踩过）：洞盖满视口的充要条件是每条边的法向偏移
 * 都超过该边最靠外的视口角——
 *
 * ```
 * needed = max over (视口角 p, 内法向 u_i) of  −(p − c)·u_i
 * from   = 1.05 × needed / k      （k = 内切半径系数 0.5）
 * ```
 *
 * **不是** max +(p−c)·u_i（符号反了：算出的是「角在多远之外」不是「洞要多大」，from 放大
 * 10% 以上、起手空转 125ms → 240ms），**也不是**正向的 `getMaxRadiusToCorners` ×
 * `TRIANGLE_CIRCUMRADIUS_FACTOR`——欧氏外接圆判据对三角形多留 12%，代价是 32% 的时长
 * 画面完全静止（RIPPLE 反向同款教训）。1.05 余量带来约 125ms 起手空转，是 CIRCLE /
 * DIAMOND 反向的既有基线，不是新增缺陷。
 */
export const TRIANGLE_REVERSE_COVERAGE_FACTOR = SQUARE_COVERAGE_MARGIN

/** 等边三角形的内切半径系数：a = v × 0.5（外接圆半径 = 2a） */
export const TRIANGLE_REVERSE_INRADIUS_FACTOR = 0.5

/** 顶点朝上等边三角形三条边的内法向（CSS 角度，0deg 朝上） */
const TRIANGLE_REVERSE_EDGE_NORMALS = [0, 120, 240]

/**
 * 末帧三条边同时穿过触发点时，像素中心恰好落在边界上仍会被 transparent 命中。
 * 给透明芯一个不可见的 1px 内缩，让三半平面的交集在终帧严格为空；
 * 0.01px 仍会被 view-transition 伪元素的栅格化在轴心留下约 0.58 alpha 的旧主题像素。
 */
const TRIANGLE_REVERSE_TERMINAL_BIAS_PX = 1

export function getTriangleReverseRevealSpec(center: Point, viewport: Size): RevealMaskSpec {
  const { width, height } = viewport
  const k = TRIANGLE_REVERSE_INRADIUS_FACTOR
  const corners: Array<[number, number]> = [[0, 0], [width, 0], [0, height], [width, height]]
  const normals = TRIANGLE_REVERSE_EDGE_NORMALS.map((angle) => {
    const rad = (angle * Math.PI) / 180
    return { angle, ux: Math.sin(rad), uy: -Math.cos(rad) }
  })
  // from = 1.05 × needed / k：needed 是「盖住视口所需的最小法向偏移」（推导见函数注释）
  const needed = Math.max(
    ...normals.map(({ ux, uy }) =>
      Math.max(...corners.map(([x, y]) => -(x - center.x) * ux - (y - center.y) * uy)),
    ),
  )
  const from = roundTo((needed * TRIANGLE_REVERSE_COVERAGE_FACTOR) / k, 2)
  const v = `var(${REVEAL_VAR})`
  const feather = `min(calc(${v} * ${k / 2}), 0.5px)`
  // 半平面层：S = L/2 + (触发点 − 视口中心)·u 烘进 px 常量；边界 = S − v×k，±0.5px 斜坡
  const halfPlane = ({ angle, ux, uy }: { angle: number; ux: number; uy: number }): string => {
    const lineHalf = (Math.abs(width * ux) + Math.abs(height * uy)) / 2
    const s = roundTo(lineHalf + (center.x - width / 2) * ux + (center.y - height / 2) * uy, 2)
    return (
      `linear-gradient(${angle}deg, #000 0 calc(${s}px - ${v} * ${k} - ${feather}),` +
      ` transparent calc(${s}px - ${v} * ${k} + ${feather} + ${TRIANGLE_REVERSE_TERMINAL_BIAS_PX}px))`
    )
  }
  return {
    from,
    to: 0,
    maskImage: normals.map(halfPlane).join(', '),
    maskSize: '100% 100%, 100% 100%, 100% 100%',
    maskRepeat: 'no-repeat, no-repeat, no-repeat',
  }
}

/**
 * HEXAGON 反向（P3-11 补全）：尖顶朝上六边形洞从视口六边向触发点收拢。
 * 与 DIAMOND 同为「透明芯条带」构造——六边形 = 三条轴（每轴成一对平行边，共 6 条边）
 * 的条带**交集**（默认 `add`，免 `@supports`）。轴取 90° / 150° / 210°：A=90 的法向是
 * 水平向量 → 左右两条竖直边，六边形上下出顶点 = 尖顶朝上，与正向 `HEXAGON_MASK_IMAGE`
 * 的顶点极角 −90 + 60k 朝向一致；**改 0/60/120 会得到平顶六边形**，且逐像素判据是自洽的
 * （预测跟着轴走、抓不到这个错），只能对照正向蒙版顶点（预检踩过的坑）。
 *
 * 几何常量（烘进 stop 的 px）：与 TRIANGLE 反向同式，`S = L/2 + (触发点 − 视口中心)·u`、
 * `L = |W·sinA| + |H·cosA|`；条带半宽 = 内切半径 a = cos30° × v，**k 用 `ceil4` 向上取**
 * （0.8661）：round2 的 0.87 会让内切半径小 0.4%（v=1048 时 4.2px），吃掉覆盖余量。
 * 羽化宽度随 v 收窄到 0（`min(v×k/2, 0.5px)`），同 DIAMOND；v→0 时三条透明芯各自
 * 塌成过触发点的零宽线，交集收缩为触发点，末帧不留旧主题像素。
 *
 * from 推导：条带是**双侧**约束（透明 ⇔ |(p−c)·u| < v·k），与 TRIANGLE 半平面的单侧
 * `−(p−c)·u` 不同，needed 必须取**绝对值**的最大值——
 *
 * ```
 * needed = max over (视口角 p, 轴法向 u_i) of |(p − c)·u_i|
 * from   = 1.05 × needed / k
 * ```
 *
 * （预检样本 1280×800 / 触发点 (853.59, 294)：needed = 865.01px、from = 1048.76px；
 * 欧氏外接圆判据会多留 14.7%，起手空转 125ms → 240ms，与 TRIANGLE 反向同一教训。）
 * 1.05 余量 ≈ 125ms 起手空转 = CIRCLE / DIAMOND / TRIANGLE 反向的既有基线。
 */
export const HEXAGON_REVERSE_COVERAGE_FACTOR = SQUARE_COVERAGE_MARGIN

/** 六边形内切半径（边心距）系数：a = v × ceil4(cos30°) = v × 0.8661，向上取整防欠覆盖 */
export const HEXAGON_REVERSE_APOTHEM_FACTOR = ceil4(Math.cos(Math.PI / 6))

/** 尖顶朝上六边形三条条带轴的轴法向（CSS 角度，0deg 朝上） */
const HEXAGON_REVERSE_STRIP_AXES = [90, 150, 210]

export function getHexagonReverseRevealSpec(center: Point, viewport: Size): RevealMaskSpec {
  const { width, height } = viewport
  const k = HEXAGON_REVERSE_APOTHEM_FACTOR
  const corners: Array<[number, number]> = [[0, 0], [width, 0], [0, height], [width, height]]
  const normals = HEXAGON_REVERSE_STRIP_AXES.map((angle) => {
    const rad = (angle * Math.PI) / 180
    return { angle, ux: Math.sin(rad), uy: -Math.cos(rad) }
  })
  // from = 1.05 × needed / k：条带双侧约束，needed 是「盖住视口所需的最小条带半宽」（推导见函数注释）
  const needed = Math.max(
    ...normals.map(({ ux, uy }) =>
      Math.max(...corners.map(([x, y]) => Math.abs((x - center.x) * ux + (y - center.y) * uy))),
    ),
  )
  const from = roundTo((needed * HEXAGON_REVERSE_COVERAGE_FACTOR) / k, 2)
  const v = `var(${REVEAL_VAR})`
  const feather = `min(calc(${v} * ${k / 2}), 0.5px)`
  // 透明芯条带层：S = L/2 + (触发点 − 视口中心)·u 烘进 px 常量；芯边界 = S ± v×k，±0.5px 斜坡
  const strip = ({ angle, ux, uy }: { angle: number; ux: number; uy: number }): string => {
    const lineHalf = (Math.abs(width * ux) + Math.abs(height * uy)) / 2
    const s = roundTo(lineHalf + (center.x - width / 2) * ux + (center.y - height / 2) * uy, 2)
    return (
      `linear-gradient(${angle}deg, #000 0 calc(${s}px - ${v} * ${k} - ${feather}),` +
      ` transparent calc(${s}px - ${v} * ${k} + ${feather}) calc(${s}px + ${v} * ${k} - ${feather}),` +
      ` #000 calc(${s}px + ${v} * ${k} + ${feather}))`
    )
  }
  return {
    from,
    to: 0,
    maskImage: normals.map(strip).join(', '),
    maskSize: '100% 100%, 100% 100%, 100% 100%',
    maskRepeat: 'no-repeat, no-repeat, no-repeat',
  }
}

export function isRevealAnimationType(type: ThemeAnimationType): boolean {
  return type === ThemeAnimationType.BLINDS || type === ThemeAnimationType.SCAN
    || type === ThemeAnimationType.CURTAIN
}

/** 按动画类型分发属性驱动规格；仅接受 BLINDS / SCAN / CURTAIN（QR_GRID 走独立的双层蒙版规格） */
export function getRevealMaskSpec(
  type: ThemeAnimationType,
  direction: ThemeAnimationDirection,
  slatWidth: number,
  viewport: Size,
  reverse = false,
): RevealMaskSpec {
  if (type === ThemeAnimationType.BLINDS) return getBlindsRevealSpec(direction, slatWidth)
  if (type === ThemeAnimationType.CURTAIN) return getCurtainMaskSpec(viewport, direction, reverse)
  return getScanRevealSpec(direction, viewport)
}

/**
 * QR_GRID：方块格子——百叶窗的二维版。新截图层挂"列约束 ∩ 行约束"的双层渐变蒙版：
 * 列层是按格距平铺的竖条、行层是按格距平铺的横条，intersect 后即每格一个方块，
 * 方块随注册属性同步生长、末帧相邻方块融为整屏（末帧必须完全覆盖，同 BLINDS 的叶片）。
 * `direction` 决定方块的锚定角：LTR = 左上（向右下长）、RTL = 右上、TTB = 顶边中点（向下）、
 * BTT = 底边中点（向上）。不支持 mask-composite 的引擎按 @supports 降级为推进轴单层条带
 * （观感同百叶窗，见 styles.ts）。
 */
export interface QrGridMaskSpec {
  /** 揭开进度变量的起止值（px）：-2×软边起步（起始帧整屏旧主题），格距收尾（方块融为整屏） */
  from: number
  to: number
  /** 基线（不支持 mask-composite 的引擎）：沿推进轴的单层条带渐变 */
  baselineImage: string
  baselineSize: string
  /** 方块双层蒙版：列约束（x）与行约束（y）两条渐变，逗号拼接 */
  cellImage: string
  /** 双层各自的 mask-size，逗号拼接 */
  cellSize: string
}

/** QR_GRID 方块格距（px）：与 options 默认值同源，避免两处常量漂移。 */
export const QR_GRID_CELL_PX = CELL_SIZE_DEFAULT

/** QR_GRID 各方向的锚定参数：推进轴（列/行）渐变角 + 垂直轴渐变角 */
interface QrGridDirectionSpec {
  /** 推进轴（先揭示的轴）渐变角：LTR/RTL = 90/270（列层），TTB/BTT = 180/0（行层），恒为起始边生长 */
  leadAngle: 90 | 270 | 180 | 0
  /** 垂直轴渐变角：水平推进（LTR/RTL）恒为 180（自顶向下）；垂直推进（TTB/BTT）为 90（自左向右） */
  crossAngle: 90 | 180
  /** 垂直轴是否为推进轴（决定基线层取哪条渐变与 mask-size 的轴） */
  leadIsX: boolean
}

const QR_GRID_DIRECTION: Record<ThemeAnimationDirection, QrGridDirectionSpec> = {
  [ThemeAnimationDirection.LTR]: { leadAngle: 90, crossAngle: 180, leadIsX: true },
  [ThemeAnimationDirection.RTL]: { leadAngle: 270, crossAngle: 180, leadIsX: true },
  [ThemeAnimationDirection.TTB]: { leadAngle: 180, crossAngle: 90, leadIsX: false },
  [ThemeAnimationDirection.BTT]: { leadAngle: 0, crossAngle: 90, leadIsX: false },
}

/** 从格子起始边生长的条带渐变（与 BLINDS 叶片同构）：不透明段 0→r，软边 f */
function qrEdgeGradient(angle: number, feather: number): string {
  const v = `var(${REVEAL_VAR})`
  return `linear-gradient(${angle}deg, #000 0 ${v}, transparent calc(${v} + ${feather}px))`
}

/** 从中心向两侧对称生长的条带渐变：不透明段 50%±r/2，两侧各带软边 f（CURTAIN 主层与 QR_GRID 垂直轴层共用） */
function centerBandGradient(axisAngle: 90 | 180, feather: number): string {
  const v = `var(${REVEAL_VAR})`
  return (
    `linear-gradient(${axisAngle}deg, transparent calc(50% - ${v} / 2 - ${feather}px),` +
    ` #000 calc(50% - ${v} / 2) calc(50% + ${v} / 2),` +
    ` transparent calc(50% + ${v} / 2 + ${feather}px))`
  )
}

export function getQrGridMaskSpec(direction: ThemeAnimationDirection, cellSize: number = QR_GRID_CELL_PX): QrGridMaskSpec {
  const spec = QR_GRID_DIRECTION[direction]
  const feather = getBlindsFeatherPx(cellSize)
  // 起始值取 -2×软边：edge 锚定只需 -f 即不可见，center 锚定（±r/2）需要 -2f，统一取后者
  const from = -2 * feather
  // 推进轴层：LTR/RTL = 列层（竖条），TTB/BTT = 行层（横条）；垂直轴层恒为对称中心生长
  const leadGradient = qrEdgeGradient(spec.leadAngle, feather)
  const crossGradient = centerBandGradient(spec.crossAngle, feather)
  const leadSize = spec.leadIsX ? `${cellSize}px 100%` : `100% ${cellSize}px`
  const crossSize = spec.leadIsX ? `100% ${cellSize}px` : `${cellSize}px 100%`
  return {
    from,
    to: cellSize,
    baselineImage: leadGradient,
    baselineSize: leadSize,
    cellImage: `${crossGradient}, ${leadGradient}`,
    cellSize: `${crossSize}, ${leadSize}`,
  }
}

/**
 * QR_GRID 圆点格（`cellShape: 'dot'`，v1.15）：单层平铺 radial-gradient，每格一个圆
 * 从格中心同步长大——**免 `@supports`**（不需要 intersect，与双层方块格不同路）。
 * 完全复用属性驱动的 `RevealMaskSpec` + `buildRevealAnimationCSS`（styles.ts 零改动），
 * `mask-size` 就是格距（平铺周期）、`repeat` 平铺。
 *
 * 末帧覆盖数学：相邻圆心距 = 格距，圆要盖住整格需半径 ≥ 半对角线（格距 × √2 / 2），
 * 即**直径终值 ≥ 格距 × √2** 才无缝（`to = ceil(格距 × √2 / 2)`）。`from = -软边`：
 * 圆半径为负时渐变 stop 单调化把实心段夹成零宽，首帧整屏透出旧主题（同 BLINDS 叶片）。
 *
 * `direction` 对圆点格**静默**：单层平铺没有推进轴，四向的圆都是同步从各自格中心生长
 * （方块格的方向感来自 lead 层的起始边生长，圆点格没有这一层）。这正是它不撞约束 4 的
 * 原因——它是 QR_GRID 的参数变体而非新类型；探针四向实测观感一致（见 requirements §10）。
 */
export function getQrGridDotRevealSpec(cellSize: number = QR_GRID_CELL_PX): RevealMaskSpec {
  const feather = getBlindsFeatherPx(cellSize)
  const v = `var(${REVEAL_VAR})`
  return {
    from: -feather,
    to: Math.ceil(cellSize * Math.SQRT1_2),
    maskImage: `radial-gradient(circle, #000 0 ${v}, transparent calc(${v} + ${feather}px))`,
    maskSize: `${cellSize}px ${cellSize}px`,
    maskRepeat: 'repeat',
  }
}

export function isQrGridAnimationType(type: ThemeAnimationType): boolean {
  return type === ThemeAnimationType.QR_GRID
}

/**
 * RIPPLE：水滴涟漪——仍是"从触发点圆面积扩大"，但揭开前缘不是一条干净的边，
 * 而是主波峰 + 若干圈衰减余波的环带。与 BLINDS / SCAN 同属属性驱动揭开（蒙版盒子静止、
 * 只有 `REVEAL_VAR` 在动，CSS 复用 buildRevealAnimationCSS），差别有两处：
 *
 * 1. 渐变是 radial 且需要触发点——圆心写进 mask-image 串本身（同 `CIRCLE + reverse` 的洞式），
 *    所以它消费 center，而 BLINDS / SCAN 不消费；
 * 2. 波峰用部分 alpha（而非 >1）：蒙版 alpha 就是新截图层的不透明度，半幅环带叠在完整
 *    垫底的旧层上，观感是透亮的水线；波谷用 transparent 露出旧主题，形成明暗相间的环。
 *
 * 半径以「波长 W 的整数倍」表达：波峰在 R + kW（k = 0…余波圈数），波谷在半整数位，
 * 最外波谷即前缘。`REVEAL_VAR` 从 0 长到 `CIRCLE 终半径 + 前缘外沿`，末帧实心段远超
 * 视口最远角——本库的硬约束「mask 在样式移除前持续生效，末帧必须完全覆盖」在此同样成立。
 */
export const RIPPLE_TRAIL_COUNT = 2
export const RIPPLE_CREST_ALPHA = 0.5
const RIPPLE_TRAIL_DECAY = 0.55
/** 实心水面止于 `R - 1 × W`（留一格给主波峰前的波谷） */
const RIPPLE_SOLID_LAG_WAVES = 1

/** 前缘外沿（px）：最外一圈波谷到实心段的距离，`REVEAL_VAR` 终值要加上它 */
export function getRippleFrontExtentPx(waveWidth: number): number {
  return (RIPPLE_TRAIL_COUNT + 0.5) * waveWidth
}

/** 以波长为单位的环带位置 → `calc()` 表达式（0 格即 var 本身，负格走减号且两侧留空格） */
function rippleStop(waveWidth: number, waves: number): string {
  const v = `var(${REVEAL_VAR})`
  const offset = roundTo(waves * waveWidth, 2)
  if (offset === 0) return v
  return `calc(${v} ${offset > 0 ? '+' : '-'} ${Math.abs(offset)}px)`
}

/**
 * 环带 stop 序列。正向是"实心水面 + 主峰 + 两圈衰减余波"；`invert = true` 返回它的
 * **补集**——同一批位置上把 alpha 换成 `1 - a`，供反向揭开用。正向与反向共用这一份
 * 定义，避免两条波带结构各自演化后失配。
 */
function rippleStops(waveWidth: number, invert: boolean): string {
  const at = (alpha: number): string => {
    const a = invert ? 1 - alpha : alpha
    return a === 0 ? 'transparent' : a === 1 ? '#000' : `rgba(0, 0, 0, ${roundTo(a, 3)})`
  }
  const stops = [
    `${at(1)} 0 ${rippleStop(waveWidth, -RIPPLE_SOLID_LAG_WAVES)}`,
    `${at(0)} ${rippleStop(waveWidth, -0.5)}`,
  ]
  for (let wave = 0; wave <= RIPPLE_TRAIL_COUNT; wave += 1) {
    const alpha = wave === 0
      ? RIPPLE_CREST_ALPHA
      : RIPPLE_CREST_ALPHA * RIPPLE_TRAIL_DECAY ** wave
    stops.push(`${at(alpha)} ${rippleStop(waveWidth, wave)}`)
    stops.push(`${at(0)} ${rippleStop(waveWidth, wave + 0.5)}`)
  }
  return stops.join(', ')
}

export function getRippleRevealSpec(center: Point, viewport: Size, waveWidth: number): RevealMaskSpec {
  return {
    from: 0,
    to: getMaxRadiusToCorners(center, viewport) * CIRCLE_SIZE_FACTOR + getRippleFrontExtentPx(waveWidth),
    maskImage: `radial-gradient(circle at ${roundTo(center.x, 2)}px ${roundTo(center.y, 2)}px, ${rippleStops(waveWidth, false)})`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
  }
}

/**
 * RIPPLE 反向：水面从四周向内收拢，环带随之往中心走。串是正向的补集、区间反向，
 * **但两端都不能照抄正向**（探针实测）：
 *
 * - 终点取 `-前缘宽度` 而非 0：主峰 α=0.5 取补后仍是 0.5，收到 0 会在中心留一个
 *   约半透明的圆点（末帧扫描 18 个半透明采样点），过冲一整个前缘才收干净。
 * - 起点取 `maxRadius + 前缘宽度` 而非正向的 `2.1 × maxRadius + 前缘`：那个 2.1 是
 *   为**正向**覆盖留的余量，反向用不上——照抄会让透明核先空收掉视口最远角以外那一大段，
 *   实测前 60% 的时间里屏幕毫无变化。
 */
export function getRippleReverseRevealSpec(center: Point, viewport: Size, waveWidth: number): RevealMaskSpec {
  const front = getRippleFrontExtentPx(waveWidth)
  return {
    from: getMaxRadiusToCorners(center, viewport) + front,
    to: -front,
    maskImage: `radial-gradient(circle at ${roundTo(center.x, 2)}px ${roundTo(center.y, 2)}px, ${rippleStops(waveWidth, true)})`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
  }
}

/** RIPPLE 分发：与角度族同构，reverse 位决定出正向还是补集串 */
export function getRippleMaskSpec(
  center: Point,
  viewport: Size,
  waveWidth: number,
  reverse = false,
): RevealMaskSpec {
  return reverse
    ? getRippleReverseRevealSpec(center, viewport, waveWidth)
    : getRippleRevealSpec(center, viewport, waveWidth)
}

export function isRippleAnimationType(type: ThemeAnimationType): boolean {
  return type === ThemeAnimationType.RIPPLE
}

/**
 * 角度驱动揭开（CLOCK_SWEEP / FAN）：与 RIPPLE 同一套静止蒙版盒子，只是动画量从
 * `<length>` 换成 `<angle>`、渐变从 radial 换成 conic。
 *
 * 关键便利：conic-gradient 覆盖的是**角度**而不是半径——从轴心出发的任意射线都有颜色，
 * 所以扫满一周时整个平面必然盖住，不存在 CIRCLE 家族"终半径要够到视口最远角"的计算问题。
 * CSS conic 的 `0deg` 就是 12 点方向、顺时针为正，做"时钟擦除"不需要角度偏移。
 */
export const FULL_CIRCLE_DEG = 360

/** conic 渐变的轴心（视口坐标；轴心静止不动，故无需像素对齐，同洞式圆心的处理） */
function conicAt(center: Point): string {
  return `${roundTo(center.x, 2)}px ${roundTo(center.y, 2)}px`
}

/**
 * CLOCK_SWEEP：实心扇形从 12 点顺时针扫出，前缘留一条 `CLOCK_SWEEP_TAIL_DEG` 的软尾
 * （观感同 SCAN 的前缘带，只是弯成了弧）。`to = 360 + 尾宽`：末帧实心段止于 360°，
 * 软尾整体转出画面，全平面实心。
 */
export const CLOCK_SWEEP_TAIL_DEG = 12

export function getClockSweepRevealSpec(center: Point): RevealMaskSpec {
  const v = `var(${SWEEP_VAR})`
  return {
    from: 0,
    to: FULL_CIRCLE_DEG + CLOCK_SWEEP_TAIL_DEG,
    maskImage:
      `conic-gradient(from 0deg at ${conicAt(center)}, ` +
      `#000 0 calc(${v} - ${CLOCK_SWEEP_TAIL_DEG}deg), transparent ${v})`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
    varName: SWEEP_VAR,
    unit: 'deg',
  }
}

/**
 * FAN：`bladeCount` 片楔形扇叶同时从各自周期的起始边向终止边旋开，末帧拼成整圆。
 * 每片是硬边（`#000 0 open` + `transparent open step`）——这里做不了软尾：软尾会让
 * 周期末残留一段渐变淡出，末帧就留一圈永不闭合的缝，违反"末帧必须完全覆盖"。
 * 硬边也更贴扇叶的锐利直边。`step` 必须整除 360，故 bladeCount 限整数。
 *
 * 观感是"扇叶旋开"，不是相机光圈的"中央孔径收缩"——后者需要半径维度，
 * 而 conic 只有角度维度，表达不了（故本类型定名 FAN 而非 IRIS）。
 */
export function getFanBladeStepDeg(bladeCount: number): number {
  return roundTo(FULL_CIRCLE_DEG / bladeCount, 4)
}

export function getFanRevealSpec(center: Point, bladeCount: number): RevealMaskSpec {
  const v = `var(${SWEEP_VAR})`
  const step = getFanBladeStepDeg(bladeCount)
  return {
    from: 0,
    to: step,
    maskImage:
      `repeating-conic-gradient(from 0deg at ${conicAt(center)}, ` +
      `#000 0 ${v}, transparent ${v} ${step}deg)`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
    varName: SWEEP_VAR,
    unit: 'deg',
  }
}

/** 角度驱动族（CLOCK_SWEEP / FAN）；与 px 驱动的 BLINDS / SCAN / RIPPLE 互斥 */
export function isSweepAnimationType(type: ThemeAnimationType): boolean {
  return type === ThemeAnimationType.CLOCK_SWEEP || type === ThemeAnimationType.FAN
}

/**
 * FAN 的反向规格：扇叶"合拢"——已旋开的部分反过来变透明，新主题从各片扇叶的终止边
 * 显出、向起始边收拢。构造是**正向串取补 + 区间反向**（`--sweep` 从 step 收到 0）。
 *
 * 之所以只有 FAN 能这么做：它是硬边（无羽化），透明带塌到零宽时 `transparent` 与 `#000`
 * 两组 stop 同时归位到 0deg，末帧不留任何残留。CURTAIN 早期单渐变尝试曾因两条斜坡
 * 在带子塌零时交叉出凹陷而失败；现实现已改为两层 add 构造并接入 reverse，
 * 末帧覆盖由专项测试与像素取证保证（见 docs/animation-roadmap.md §4）。
 */
export function getFanReverseRevealSpec(center: Point, bladeCount: number): RevealMaskSpec {
  const v = `var(${SWEEP_VAR})`
  const step = getFanBladeStepDeg(bladeCount)
  return {
    from: step,
    to: 0,
    maskImage:
      `repeating-conic-gradient(from 0deg at ${conicAt(center)}, ` +
      `transparent 0 ${v}, #000 ${v} ${step}deg)`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
    varName: SWEEP_VAR,
    unit: 'deg',
  }
}

/**
 * CLOCK_SWEEP 反向：新主题从"尚未扫过"的一侧显出，边界**逆时针**回退。
 * 观感上等于当初搁置的"顺 / 逆时针"参数——补集扇形 `[v, 360]` 的边界随 v 从
 * 372 收到 0 就是逆时针转的，所以不必再单开一个方向选项。
 *
 * 12° 软尾跟着镜像到内缘，但尾宽随 v 收窄到 0（`min(v, 12deg)`）。区间显式拆成
 * `transparent [0, v-tail] / #000 [v-tail, v] / #000 [v, 360]`：v=372 时透明段覆盖
 * 整周，首帧旧主题全可见；v=0 时透明段与软尾一起归零，末帧 #000 覆盖整周。
 * 反向的 `from` 用正向的 `to = 360 + 尾宽` 没有浪费——conic 覆盖的是角度不是面积。
 */
export function getClockSweepReverseRevealSpec(center: Point): RevealMaskSpec {
  const v = `var(${SWEEP_VAR})`
  return {
    from: FULL_CIRCLE_DEG + CLOCK_SWEEP_TAIL_DEG,
    to: 0,
    maskImage:
      `conic-gradient(from 0deg at ${conicAt(center)}, ` +
      `transparent 0 calc(${v} - min(${v}, ${CLOCK_SWEEP_TAIL_DEG}deg)), ` +
      `#000 calc(${v} - min(${v}, ${CLOCK_SWEEP_TAIL_DEG}deg)) ${v}, #000 ${v} 360deg)`,
    maskSize: '100% 100%',
    maskRepeat: 'no-repeat',
    varName: SWEEP_VAR,
    unit: 'deg',
  }
}

/** 角度族分发；仅接受 isSweepAnimationType 命中的类型，其余按 CLOCK_SWEEP 处理 */
export function getSweepMaskSpec(
  type: ThemeAnimationType,
  center: Point,
  bladeCount: number,
  reverse = false,
): RevealMaskSpec {
  if (type === ThemeAnimationType.FAN) {
    return reverse ? getFanReverseRevealSpec(center, bladeCount) : getFanRevealSpec(center, bladeCount)
  }
  return reverse ? getClockSweepReverseRevealSpec(center) : getClockSweepRevealSpec(center)
}

/** 中心扩散形状的几何函数表（含 CIRCLE）；`type in` 即类型守卫 */
const SHAPE_GEOMETRY: Record<ShapeAnimationType, (center: Point, viewport: Size) => MaskGeometry> = {
  [ThemeAnimationType.CIRCLE]: getCircleMaskGeometry,
  [ThemeAnimationType.SQUARE]: getSquareMaskGeometry,
  [ThemeAnimationType.DIAMOND]: getDiamondMaskGeometry,
  [ThemeAnimationType.RECTANGLE]: getRectangleMaskGeometry,
  [ThemeAnimationType.HEXAGON]: getHexagonMaskGeometry,
  [ThemeAnimationType.TRIANGLE]: getTriangleMaskGeometry,
  [ThemeAnimationType.STAR]: getStarMaskGeometry,
}

export function isShapeAnimationType(type: ThemeAnimationType): type is ShapeAnimationType {
  return type in SHAPE_GEOMETRY
}

export function isBlurAnimationType(type: ThemeAnimationType): boolean {
  return type === ThemeAnimationType.CIRCLE_BLUR
}

/**
 * 按动画类型分发；未知类型按 CIRCLE 处理。blurAmount 仅被 CIRCLE_BLUR 消费。
 * `CIRCLE + reverse` 不走这里——它用的是洞式几何（getCircleRevertHoleGeometry）。
 */
export function getMaskGeometry(
  type: ThemeAnimationType,
  center: Point,
  viewport: Size,
  blurAmount = 2,
): MaskGeometry {
  if (isShapeAnimationType(type)) return SHAPE_GEOMETRY[type](center, viewport)
  if (isBlurAnimationType(type)) return getBlurCircleMaskGeometry(center, viewport, blurAmount)
  return getCircleMaskGeometry(center, viewport)
}
