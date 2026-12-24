import {
  getBlurCircleReverseRevealSpec,
  getCircleRevertHoleGeometry,
  getDiamondReverseRevealSpec,
  getHexagonReverseRevealSpec,
  getMaskGeometry,
  getPanelReverseMaskSpec,
  getQrGridDotRevealSpec,
  getQrGridMaskSpec,
  getRevealMaskSpec,
  getRippleMaskSpec,
  getSweepMaskSpec,
  getTriangleReverseRevealSpec,
  getTriggerCenter,
  isBlurAnimationType,
  isPanelReverseAnimationType,
  isQrGridAnimationType,
  isRevealAnimationType,
  isRippleAnimationType,
  isSweepAnimationType,
} from './masks'
import type { RectProvider, Size } from './masks'
import { buildAnimationCSS, injectAnimationStyle, removeAnimationStyle, resolveStyleNonce } from './styles'
import { ThemeAnimationType, resolveAnimationOptions } from './types'
import type { ThemeAnimationOptions } from './types'
import { hasThemeClass } from './uncontrolled'

/** 最小 ViewTransition 结构，不依赖特定版本 lib.dom 的声明 */
export interface ViewTransitionLike {
  finished: Promise<void>
  ready?: Promise<void>
  updateCallbackDone?: Promise<void>
  skipTransition?: () => void
}

/**
 * `domUpdate` 返回此哨兵表示"新截图尚未就绪，继续转场只会拍到旧主题"——
 * `runThemeTransition` 会立即 `skipTransition()`，把动画让位给无动画直切
 * （状态已由 domUpdate 落地，跳过的只是视觉效果）。
 */
export const SKIP_TRANSITION = Symbol.for('theme-switch-animation.skip-transition')

/** `domUpdate` 允许的返回值：任意 Promise（浏览器只等它结算，返回值被忽略），或 SKIP_TRANSITION */
export type DomUpdateResult = unknown | typeof SKIP_TRANSITION

export type DomUpdate = () => void | DomUpdateResult | Promise<DomUpdateResult>

type DocumentWithViewTransition = Document & {
  startViewTransition: (update: DomUpdate) => ViewTransitionLike
}

export interface RunThemeTransitionParams {
  /** 在转场回调内执行的 DOM 更新；降级时也会被原样调用，保证状态永远正确 */
  domUpdate: DomUpdate
  /** 动画参数，缺省项使用默认值 */
  options?: ThemeAnimationOptions
  /** 触发元素，CIRCLE 以其中心为圆心；缺省用视口中心 */
  trigger?: RectProvider | null
  /**
   * 目标 document。缺省取全局 `document`；SSR 下没有 `document`（或显式传 `null`）
   * 会直接走降级路径。
   */
  doc?: Document | null
  /**
   * 本次切换的目标暗色状态（`reverse: 'auto'` 判定方向用）。缺省按非受控契约推导：
   * 转场前 `<html>` 的类名即当前主题，toggle 后必为取反。
   * 受控模式下外部系统可能写 `data-theme` 而非 class，或状态与 class 短暂不同步，
   * 调用方已知 `next = !isDark`，应显式传入而不是让 core 从 class 反推。
   */
  nextIsDark?: boolean
}

export interface RunThemeTransitionResult {
  /** 是否真正启动了 View Transition；`false` 表示已降级为无动画直切 */
  animated: boolean
  /** 转场结束（降级时为 `domUpdate` 完成）。`domUpdate` 抛错时 reject */
  finished: Promise<void>
}

export function supportsViewTransition(doc: Document | null | undefined): doc is DocumentWithViewTransition {
  return !!doc && typeof (doc as Partial<DocumentWithViewTransition>).startViewTransition === 'function'
}

export function prefersReducedMotion(win: Pick<Window, 'matchMedia'> | null | undefined): boolean {
  if (!win || typeof win.matchMedia !== 'function') return false
  try {
    return win.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/** 降级判定：SSR、无 `startViewTransition`、`prefers-reduced-motion: reduce` 任一命中即跳过动画 */
export function shouldSkipTransition(doc: Document | null | undefined): boolean {
  if (!supportsViewTransition(doc)) return true
  return prefersReducedMotion(doc.defaultView)
}

export function getViewportSize(doc: Document): Size {
  const win = doc.defaultView
  return {
    width: win?.innerWidth ?? doc.documentElement.clientWidth,
    height: win?.innerHeight ?? doc.documentElement.clientHeight,
  }
}

/** 每个文档至多一个待清理定时器；跨文档（iframe / 多窗口）互不清除对方的 */
const pendingCleanups = new WeakMap<Document, ReturnType<typeof setTimeout>>()

/**
 * 转场结束后延迟 `duration` 再移除样式。只清理自己注入的那个节点：
 * 若期间已有新一轮转场重新注入，旧定时器不得误删新样式。
 */
function scheduleCleanup(doc: Document, delay: number, node: HTMLStyleElement): void {
  const previous = pendingCleanups.get(doc)
  if (previous !== undefined) clearTimeout(previous)
  const timer = setTimeout(() => {
    if (pendingCleanups.get(doc) === timer) pendingCleanups.delete(doc)
    // 身份用节点引用判定：注入从不复用旧节点，新一轮注入会先 removeAnimationStyle
    // 把旧节点摘下（isConnected = false），此处自然跳过，免疫与页面元素撞 id 的误删
    if (node.isConnected) removeAnimationStyle(doc)
  }, delay)
  pendingCleanups.set(doc, timer)
}

/** 立即清掉 doc 的待清理定时器（新一轮转场已接管样式时，旧定时器不再有意义） */
function cancelCleanup(doc: Document): void {
  const timer = pendingCleanups.get(doc)
  if (timer !== undefined) {
    clearTimeout(timer)
    pendingCleanups.delete(doc)
  }
}

function resolveDocument(doc: Document | null | undefined): Document | null {
  if (doc !== undefined) return doc
  return typeof document === 'undefined' ? null : document
}

/**
 * 转场被跳过时浏览器以 AbortError（DOMException，name === 'AbortError'）结算 finished。
 * Safari 的 view transition 实现不置 name（领域内已知差异），同时兜底匹配消息文本。
 * 不用 instanceof（Error / DOMException）：jsdom 等环境的 DOMException 不继承全局 Error，
 * 且跨 realm 的 instanceof 不可靠，只按结构判断。
 */
function isSkippedTransitionError(error: unknown): boolean {
  if (error === null || typeof error !== 'object') return false
  const name = (error as { name?: unknown }).name
  if (typeof name === 'string' && name === 'AbortError') return true
  const message = (error as { message?: unknown }).message
  return typeof message === 'string' && /transition.*skip|skip.*transition/i.test(message)
}

/**
 * 编排一次主题切换：
 * - 可以动画：注入样式 → `startViewTransition(wrapped)` → 结束后清理样式；
 * - 需要降级：直接调用 `domUpdate`，状态照常更新，只是没有动画。
 *
 * `domUpdate` 返回 `SKIP_TRANSITION` 时（新截图尚未就绪），立即 `skipTransition()`
 * 让动画让位给直切——状态已经落地，直切是此时唯一不产生"旧→旧"空转动画的处理。
 */
export function runThemeTransition(params: RunThemeTransitionParams): RunThemeTransitionResult {
  const { domUpdate, trigger, nextIsDark } = params
  const doc = resolveDocument(params.doc)
  const resolved = resolveAnimationOptions(params.options)

  if (!supportsViewTransition(doc) || prefersReducedMotion(doc.defaultView)) {
    // 正常路径保持同步调用 domUpdate（适配层依赖点击后立即落地状态）；仅把同步抛错
    // 转成 finished rejection，与动画路径的错误语义统一。
    let finished: Promise<void>
    try {
      finished = Promise.resolve(domUpdate()).then(() => undefined)
    } catch (error) {
      finished = Promise.reject(error)
    }
    finished.catch(() => {})
    return { animated: false, finished }
  }

  const viewport = getViewportSize(doc)
  const center = getTriggerCenter(trigger, viewport)
  // `reverse: 'auto'` 需要知道本次是不是切回亮色：nextIsDark 显式传入（受控模式调用方
  // 已知 next = !isDark）；缺省按非受控契约推导——转场前 <html> 的类名即当前（旧）主题，
  // toggle 后必为取反。
  const toDark = nextIsDark ?? !hasThemeClass(doc, resolved.darkClassName)
  // 本次转场是否走反向形态。只有已接入的类型才算数：CIRCLE / FAN / RIPPLE / CLOCK_SWEEP /
  // CURTAIN / SQUARE / RECTANGLE / CIRCLE_BLUR / DIAMOND / TRIANGLE / HEXAGON。其余传 reverse
  // 静默忽略：形状族真正的分界是凸 vs 凹（P3-11 预检修正了 roadmap §4 原来那句「非轴对齐
  // 所以不做」）——STAR 是唯一真凹、半平面/条带/扇形层构造都表达不了凹轮廓（还撞 FAN@5，
  // 见 roadmap §4）；BLINDS / SCAN / QR_GRID 由 direction 占那根轴（见 roadmap §4）。
  const reverseCapable = resolved.animationType === ThemeAnimationType.CIRCLE
    || resolved.animationType === ThemeAnimationType.FAN
    || resolved.animationType === ThemeAnimationType.RIPPLE
    || resolved.animationType === ThemeAnimationType.CLOCK_SWEEP
    || resolved.animationType === ThemeAnimationType.CURTAIN
    || isPanelReverseAnimationType(resolved.animationType)
    || isBlurAnimationType(resolved.animationType)
    || resolved.animationType === ThemeAnimationType.DIAMOND
    || resolved.animationType === ThemeAnimationType.TRIANGLE
    || resolved.animationType === ThemeAnimationType.HEXAGON
  const collapse = reverseCapable
    && (resolved.reverse === true || (resolved.reverse === 'auto' && !toDark))
  // CIRCLE 的反向用洞式蒙版：挂新截图层、掏一个从全屏收缩到 0 的洞（层序与 CIRCLE 一致、
  // 不需要给旧层 z-index），蒙版盒子静止、只有注册半径在动（详见 §附录六）。
  // 其余四个接入类型由各自的 spec 生成器出反向串，不经过这里。
  const holeGeometry = collapse && resolved.animationType === ThemeAnimationType.CIRCLE
    ? getCircleRevertHoleGeometry(center, viewport)
    : undefined
  // 属性驱动揭开（BLINDS / SCAN / RIPPLE / CLOCK_SWEEP / FAN）：蒙版盒子静止、注册属性在动，
  // 共用同一 CSS 生成器。BLINDS / SCAN 无触发点；RIPPLE 与角度族以触发点为波源 / 轴心。
  // SQUARE / RECTANGLE / CIRCLE_BLUR 正向走 mask-size 驱动的 geometry，反向才落到 reveal
  // 串上（四板 add / 径向洞宽羽化），与 CIRCLE 反向走 holeGeometry 的分流方式同构。
  // QR_GRID 圆点格（cellShape: 'dot'）是单层平铺 radial，免 @supports，走 reveal 同一生成器；
  // 方块格（默认）仍走独立的 qrGrid 双层规格。
  const qrGridDot = isQrGridAnimationType(resolved.animationType) && resolved.cellShape === 'dot'
    ? getQrGridDotRevealSpec(resolved.cellSize)
    : undefined
  const reveal = isRevealAnimationType(resolved.animationType)
    ? getRevealMaskSpec(resolved.animationType, resolved.direction, resolved.slatWidth, viewport, collapse)
    : isRippleAnimationType(resolved.animationType)
      ? getRippleMaskSpec(center, viewport, resolved.waveWidth, collapse)
      : isSweepAnimationType(resolved.animationType)
        ? getSweepMaskSpec(resolved.animationType, center, resolved.bladeCount, collapse)
        : qrGridDot
          ?? (collapse && isPanelReverseAnimationType(resolved.animationType)
            ? getPanelReverseMaskSpec(resolved.animationType, center, viewport)
            : collapse && isBlurAnimationType(resolved.animationType)
              ? getBlurCircleReverseRevealSpec(center, viewport, resolved.blurAmount)
              : collapse && resolved.animationType === ThemeAnimationType.DIAMOND
                ? getDiamondReverseRevealSpec(center, viewport)
                : collapse && resolved.animationType === ThemeAnimationType.TRIANGLE
                  ? getTriangleReverseRevealSpec(center, viewport)
                  : collapse && resolved.animationType === ThemeAnimationType.HEXAGON
                    ? getHexagonReverseRevealSpec(center, viewport)
                    : undefined)
  // QR_GRID：新层"列 ∩ 行"方块格子双层蒙版，同样无触发点；圆点格已在上面走 reveal。
  const qrGrid = isQrGridAnimationType(resolved.animationType) && !qrGridDot
    ? getQrGridMaskSpec(resolved.direction, resolved.cellSize)
    : undefined
  const geometry = reveal || qrGrid ? undefined : getMaskGeometry(resolved.animationType, center, viewport, resolved.blurAmount)
  const css = buildAnimationCSS({
    animationType: resolved.animationType,
    geometry,
    reveal,
    qrGrid,
    holeGeometry,
    duration: resolved.duration,
    easing: resolved.easing,
  })
  // 沿用页面已有 CSP nonce（审计 P2-03）：严格策略下内联样式不带 nonce 会被浏览器静默丢弃，
  // 表现为"点击无动画"，最难排查的那类失败。拿不到就按 'unsafe-inline' 口径工作。
  const node = injectAnimationStyle(doc, css, resolveStyleNonce(doc))

  // 包一层：捕获 domUpdate 的结算值。SKIP_TRANSITION 表示新截图尚未就绪（外部主题系统
  // 超时未写入），此时浏览器结算回调后照样截图、播放一段"旧→旧"的空转动画——检测到哨兵
  // 当场调用 skipTransition 让位给无动画直切。回调是异步调用的，此刻 transition 已赋值；
  // skip 对已结束的转场是 no-op，快速连点下前一轮已被浏览器自动跳过也不会出错。
  let transition: ViewTransitionLike | undefined
  // 用独立标志而不是 `callbackError !== undefined`：用户完全可能 `throw undefined`，
  // 那时仍要按"回调失败"处理，不能误判成正常跳过。
  let callbackFailed = false
  let callbackError: unknown
  const wrapped: DomUpdate = async () => {
    try {
      const result = await domUpdate()
      if (result === SKIP_TRANSITION) transition?.skipTransition?.()
    } catch (error) {
      // 用户异常与"浏览器跳过转场"必须区分开（审计 P1-04-1）：Chromium 在 update 回调
      // 抛错后会把 finished 结算成 AbortError，真实原因只剩 updateCallbackDone 里有；
      // 这里先记下，结算时优先 rethrow 它，AbortError 只在确实没有回调异常时才算正常跳过。
      callbackFailed = true
      callbackError = error
      throw error
    }
  }

  try {
    transition = doc.startViewTransition(wrapped)
  } catch (error) {
    // 个别环境的 startViewTransition 可能同步抛错：回滚样式并按降级语义处理。
    // 这里绝不能向外同步 throw——调用方拿到的一直是 `{ animated, finished }`，适配层
    // 直接 `finished = runThemeTransition(...)`，同步抛出会把状态落地与错误上报都打断
    // （审计 P1-04-4）。domUpdate 若再失败（二次异常），AggregateError 同时保留两个原因。
    removeAnimationStyle(doc)
    const domResult = (() => {
      try {
        return Promise.resolve(domUpdate())
      } catch (domError) {
        return Promise.reject(domError)
      }
    })()
    const failed = domResult.then(
      () => {
        throw error
      },
      (domError: unknown) => {
        const aggregate = new AggregateError([error, domError], 'startViewTransition 与 domUpdate 均失败：浏览器不可用，状态也未落地')
        throw aggregate
      },
    )
    failed.catch(() => {})
    return { animated: false, finished: failed }
  }

  const finished = transition.finished.then(
    () => {
      scheduleCleanup(doc, resolved.duration, node)
      // 回调异常先于正常结算到达：转场可能仍然"成功"，但用户代码已经失败，不能吞掉。
      if (callbackFailed) throw callbackError
    },
    (error: unknown) => {
      // 只清理自己注入的那个节点：跳过竞态下本转场结算时，固定 id 上挂的已是
      // 新一轮注入的样式——误删会让新转场裸奔（UA 默认交叉淡入淡出 + plus-lighter
      // 叠加发白），表现为屏幕闪动一下。引用判定：旧节点已被新一轮注入摘下时
      // isConnected 为 false，自然跳过。
      if (node.isConnected) {
        cancelCleanup(doc)
        removeAnimationStyle(doc)
      }
      // 回调异常优先上报：Chromium 把 update 回调的 rejection 掩盖成 AbortError，
      // 只按 AbortError 放行会把用户真实的错误静默掉（审计 P1-04-1）。
      if (callbackFailed) throw callbackError
      // 快速连点时浏览器会跳过未完成的转场（finished 以 AbortError 结算），哨兵主动
      // skip 也走同一形态。这是正常路径：状态已由 domUpdate 落地，跳过只影响视觉效果。
      if (isSkippedTransitionError(error)) return
      throw error
    },
  )
  // 适配层可能不消费 finished：库内挂一个静默 catch，避免潜在 rejection 变成全局
  // unhandledrejection 噪音；显式消费方（适配层 / 用户 await）仍能拿到 rejection。
  // ready / updateCallbackDone 同理——规范上转场被跳过 / 回调抛错时它们也会 reject
  // （实测 Chromium 快速连点会以 InvalidStateError 中止），同样无人消费。
  finished.catch(() => {})
  transition.ready?.catch(() => {})
  transition.updateCallbackDone?.catch(() => {})

  return { animated: true, finished }
}
