<script lang="ts">
  import { untrack } from 'svelte'
  import { fromAction } from 'svelte/attachments'

  import { createThemeAnimation, ThemeAnimationDirection } from 'theme-switch-animation/svelte'
  import type { ThemeAnimationCellShape, ThemeAnimationType } from 'theme-switch-animation/svelte'

  let {
    animationType,
    label,
    hint,
    duration,
    easing,
    initialDirection,
    initialSlatWidth,
    initialCellSize,
    initialCellShape,
    initialWaveWidth,
    initialBladeCount,
    initialReverse,
  }: {
    animationType: ThemeAnimationType
    label: string
    hint: string
    duration: number
    easing: string
    /** 消费 direction 的类型才传入；卡片下方的方向按钮初始选中项 */
    initialDirection?: ThemeAnimationDirection
    /** 仅 BLINDS：卡片下方的叶宽按钮初始值（px） */
    initialSlatWidth?: number
    /** 仅 QR_GRID：卡片下方的格距与格子形状按钮初始值 */
    initialCellSize?: number
    initialCellShape?: ThemeAnimationCellShape
    /** 仅 RIPPLE：卡片下方的波长按钮初始值（px） */
    initialWaveWidth?: number
    /** 仅 FAN：卡片下方的扇叶数按钮初始值 */
    initialBladeCount?: number
    /** 仅 reverse 已接通的 11 个类型：卡片下方反向三档按钮的初始值（合法值含 false，判存在用 !== undefined） */
    initialReverse?: boolean | 'auto'
  } = $props()

  const DIRECTION_OPTIONS = [
    ThemeAnimationDirection.LTR,
    ThemeAnimationDirection.RTL,
    ThemeAnimationDirection.TTB,
    ThemeAnimationDirection.BTT,
  ] as const

  const SLAT_OPTIONS = [32, 72, 128] as const

  const WAVE_OPTIONS = [10, 18, 34] as const

  const BLADE_OPTIONS = [6, 8, 12] as const

  const CELL_SIZE_OPTIONS = [32, 64, 128] as const

  const CELL_SHAPE_OPTIONS = [
    { value: 'square', label: '方块' },
    { value: 'dot', label: '圆点' },
  ] as const

  /** reverse 三档：off 恒正向 / on 恒反向 / auto 跟随切换方向（切暗正向、切亮收起） */
  const REVERSE_OPTIONS = [
    { value: false, label: 'off' },
    { value: true, label: 'on' },
    { value: 'auto', label: 'auto' },
  ] as const

  // 初始档位只取 props 的初始值（后续变化由用户点卡片下方按钮驱动），untrack 明确这是有意的一次性读取
  const initial = untrack(() => ({
    direction: initialDirection ?? ThemeAnimationDirection.LTR,
    slatWidth: initialSlatWidth ?? 72,
    cellSize: initialCellSize ?? 64,
    cellShape: (initialCellShape ?? 'square') as ThemeAnimationCellShape,
    waveWidth: initialWaveWidth ?? 18,
    bladeCount: initialBladeCount ?? 8,
    reverse: (initialReverse ?? false) as boolean | 'auto',
  }))

  // 方向 / 参数：每张卡片独立持有，互不影响
  let direction = $state<ThemeAnimationDirection>(initial.direction)
  let slatWidth = $state(initial.slatWidth)
  let cellSize = $state(initial.cellSize)
  let cellShape = $state<ThemeAnimationCellShape>(initial.cellShape)
  let waveWidth = $state(initial.waveWidth)
  let bladeCount = $state(initial.bladeCount)
  let reverse = $state<boolean | 'auto'>(initial.reverse)

  // options 必须是稳定引用 + 可变字段：适配层按引用保留并在点击时懒读，$effect 把 props /
  // 档位同步进去，下一次切换立即生效。（不能用 $derived 生成新对象——创建时捕获的引用会过期；
  // 直接传普通对象字面量则按创建时的快照工作，与 Vue 版 reactive 承接的约定同构。）
  const options = $state(
    untrack(() => ({
      animationType,
      duration,
      easing,
      direction: initial.direction,
      slatWidth: initial.slatWidth,
      cellSize: initial.cellSize,
      cellShape: initial.cellShape,
      waveWidth: initial.waveWidth,
      bladeCount: initial.bladeCount,
      reverse: initial.reverse,
    })),
  )

  $effect(() => {
    options.animationType = animationType
    options.duration = duration
    options.easing = easing
    options.direction = direction
    options.slatWidth = slatWidth
    options.cellSize = cellSize
    options.cellShape = cellShape
    options.waveWidth = waveWidth
    options.bladeCount = bladeCount
    options.reverse = reverse
  })

  // 非受控模式；转场回调内 async () => { …; await tick() }，浏览器等 Svelte DOM 更新后截图
  const { trigger, toggleTheme, isDark } = createThemeAnimation<HTMLButtonElement>(options)
  const attachTrigger = fromAction(trigger)
</script>

<div class="switch-card">
  <button
    {@attach attachTrigger}
    class="switch-button"
    data-animation-type={animationType}
    data-theme-state={$isDark ? 'dark' : 'light'}
    onclick={toggleTheme}
  >
    <strong>{label}</strong>
    <span class="hint">{hint}</span>
    <span class="state">{$isDark ? '🌙 切到亮色' : '☀️ 切到暗色'}</span>
  </button>

  {#if initialDirection}
    <div class="directions" aria-label={`${label} direction`} role="group">
      <span>direction</span>
      {#each DIRECTION_OPTIONS as d (d)}
        <button
          type="button"
          class={['chip', 'chip-sm', { active: direction === d }]}
          onclick={() => (direction = d)}
        >
          {d.toUpperCase()}
        </button>
      {/each}
    </div>
  {/if}

  {#if initialSlatWidth}
    <div class="slats" aria-label={`${label} slatWidth`} role="group">
      <span>slatWidth</span>
      {#each SLAT_OPTIONS as s (s)}
        <button
          type="button"
          class={['chip', 'chip-sm', { active: slatWidth === s }]}
          onclick={() => (slatWidth = s)}
        >
          {s}px
        </button>
      {/each}
    </div>
  {/if}

  {#if initialCellShape !== undefined}
    <div class="slats" aria-label={`${label} cell`} role="group">
      <span>cell</span>
      {#each CELL_SHAPE_OPTIONS as s (s.value)}
        <button
          type="button"
          class={['chip', 'chip-sm', { active: cellShape === s.value }]}
          onclick={() => (cellShape = s.value)}
        >
          {s.label}
        </button>
      {/each}
      {#each CELL_SIZE_OPTIONS as c (c)}
        <button
          type="button"
          class={['chip', 'chip-sm', { active: cellSize === c }]}
          onclick={() => (cellSize = c)}
        >
          {c}px
        </button>
      {/each}
    </div>
  {/if}

  {#if initialWaveWidth}
    <div class="slats" aria-label={`${label} waveWidth`} role="group">
      <span>waveWidth</span>
      {#each WAVE_OPTIONS as w (w)}
        <button
          type="button"
          class={['chip', 'chip-sm', { active: waveWidth === w }]}
          onclick={() => (waveWidth = w)}
        >
          {w}px
        </button>
      {/each}
    </div>
  {/if}

  {#if initialBladeCount}
    <div class="slats" aria-label={`${label} bladeCount`} role="group">
      <span>bladeCount</span>
      {#each BLADE_OPTIONS as b (b)}
        <button
          type="button"
          class={['chip', 'chip-sm', { active: bladeCount === b }]}
          onclick={() => (bladeCount = b)}
        >
          {b}
        </button>
      {/each}
    </div>
  {/if}

  {#if initialReverse !== undefined}
    <div class="slats" aria-label={`${label} reverse`} role="group">
      <span>reverse</span>
      {#each REVERSE_OPTIONS as r (String(r.value))}
        <button
          type="button"
          class={['chip', 'chip-sm', { active: reverse === r.value }]}
          onclick={() => (reverse = r.value)}
        >
          {r.label}
        </button>
      {/each}
    </div>
  {/if}
</div>
