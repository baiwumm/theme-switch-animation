/**
 * reverse 终帧覆盖取证的纯数据层。
 *
 * 几何公式只能证明“理论上应该盖满”，浏览器在 view-transition 伪元素上的栅格化、
 * 抗锯齿与渐变 stop 单调化仍可能留下旧主题像素。因此 CI 必须看真实末帧像素，
 * 而不是只断言 mask 字符串。
 */

export const REVERSE_TERMINAL_TYPES = Object.freeze([
  { key: 'circle', value: 'circle' },
  { key: 'fan', value: 'fan' },
  { key: 'ripple', value: 'ripple' },
  { key: 'clock-sweep', value: 'clock-sweep' },
  { key: 'curtain', value: 'curtain' },
  { key: 'square', value: 'square' },
  { key: 'rectangle', value: 'rectangle' },
  { key: 'circle-blur', value: 'circle-blur' },
  { key: 'diamond', value: 'diamond' },
  { key: 'triangle', value: 'triangle' },
  { key: 'hexagon', value: 'hexagon' },
])

/**
 * 11 类 reverse 与对应正向各跑一次；CIRCLE / DIAMOND 额外补大视口与偏心触发点，
 * 因为这两类的洞式蒙版对视口最远角与触发点位置最敏感。
 */
export function buildReverseTerminalCases() {
  const cases = REVERSE_TERMINAL_TYPES.flatMap((type) => [
    {
      name: `${type.key} reverse`,
      width: 800,
      height: 600,
      x: 400,
      y: 300,
      fromDark: true,
      animationType: type.value,
      reverse: true,
    },
    {
      name: `${type.key} forward`,
      width: 800,
      height: 600,
      x: 400,
      y: 300,
      fromDark: false,
      animationType: type.value,
      reverse: false,
    },
  ])
  cases.push(
    {
      name: 'circle reverse 1920x1080 corner',
      width: 1920,
      height: 1080,
      x: 0,
      y: 0,
      fromDark: true,
      animationType: 'circle',
      reverse: true,
    },
    {
      name: 'circle reverse 1280x800 off-center',
      width: 1280,
      height: 800,
      x: 160,
      y: 120,
      fromDark: true,
      animationType: 'circle',
      reverse: true,
    },
    {
      name: 'diamond reverse 1920x1080 corner',
      width: 1920,
      height: 1080,
      x: 0,
      y: 0,
      fromDark: true,
      animationType: 'diamond',
      reverse: true,
    },
    {
      name: 'diamond reverse 1280x800 off-center',
      width: 1280,
      height: 800,
      x: 160,
      y: 120,
      fromDark: true,
      animationType: 'diamond',
      reverse: true,
    },
  )
  return cases
}

/**
 * 取证模式旧层纯 #fff / 新层纯 #000（或反之），所以通道值可直接反推旧层残留：
 * - fromDark=false：旧白新黑，残留 = max(R, G, B)；
 * - fromDark=true：旧黑新白，残留 = 255 - min(R, G, B)。
 * 末帧合格线是整屏 maxOld === 0，即 minAlpha === 1；任何单像素残留都不放行。
 */
export function analyzeTerminalFrame(img, fromDark) {
  if (!img || !Number.isInteger(img.width) || !Number.isInteger(img.height) || img.width <= 0 || img.height <= 0) {
    throw new TypeError('analyzeTerminalFrame 需要有效图像尺寸')
  }
  const pixelCount = img.width * img.height
  if (!Number.isInteger(img.bpp) || (img.bpp !== 3 && img.bpp !== 4)) {
    throw new TypeError('analyzeTerminalFrame 需要 3 或 4 通道像素缓冲')
  }
  if (!(img.rgb instanceof Uint8Array) || img.rgb.length !== pixelCount * img.bpp) {
    throw new TypeError('analyzeTerminalFrame 需要完整 RGB/RGBA 像素缓冲')
  }

  let maxOld = 0
  let sumOld = 0
  let worstIndex = 0
  for (let i = 0; i < pixelCount; i++) {
    const offset = i * img.bpp
    const r = img.rgb[offset]
    const g = img.rgb[offset + 1]
    const b = img.rgb[offset + 2]
    const old = fromDark ? 255 - Math.min(r, g, b) : Math.max(r, g, b)
    sumOld += old
    if (old > maxOld) {
      maxOld = old
      worstIndex = i
    }
  }

  const pxAt = (x, y) => {
    const offset = (y * img.width + x) * img.bpp
    const r = img.rgb[offset]
    const g = img.rgb[offset + 1]
    const b = img.rgb[offset + 2]
    return fromDark ? 255 - Math.min(r, g, b) : Math.max(r, g, b)
  }
  return {
    minAlpha: (255 - maxOld) / 255,
    meanAlpha: (255 - sumOld / pixelCount) / 255,
    maxOldResidual: maxOld,
    worstPixel: {
      x: worstIndex % img.width,
      y: Math.floor(worstIndex / img.width),
    },
    cornersOldResidual: {
      topLeft: pxAt(0, 0),
      topRight: pxAt(img.width - 1, 0),
      bottomLeft: pxAt(0, img.height - 1),
      bottomRight: pxAt(img.width - 1, img.height - 1),
    },
  }
}
