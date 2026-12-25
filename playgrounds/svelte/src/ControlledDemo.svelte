<script lang="ts">
  import { onMount } from 'svelte'
  import { fromAction } from 'svelte/attachments'
  import { writable } from 'svelte/store'
  import type { Readable } from 'svelte/store'

  import { createThemeAnimation } from 'theme-switch-animation/svelte'
  import type { CreateThemeAnimationOptions } from 'theme-switch-animation/svelte'

  // 外部主题事实源（演示布尔与 store 两种受控源）：写 <html> 的 data-theme 属性，不与上方非受控卡片的 class 互相干扰
  let dark = $state(false)
  let storeSource = $state(false)
  const externalStore = writable(false)
  let rejectUpdate = $state(false)
  let throwError = $state(false)
  let lastCallback = $state<string>('（尚未调用）')
  let lastError = $state<string>('')

  const options: CreateThemeAnimationOptions = {
    get isDark(): boolean | Readable<boolean> {
      return storeSource ? externalStore : dark
    },
    onChange: (next: boolean) => {
      lastCallback = `onChange(${next})`
      lastError = ''
      if (rejectUpdate) return
      if (throwError) throw new Error(`onChange 主动抛错（next=${next}）`)
      dark = next
      externalStore.set(next)
      document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light')
    },
  }

  const { trigger, toggleTheme, isDark, finished } = createThemeAnimation<HTMLButtonElement>(options)
  const attachTrigger = fromAction(trigger)

  onMount(() => {
    // 卸载时清理演示写入的主题属性，避免影响后续卡片
    return () => document.documentElement.removeAttribute('data-theme')
  })
</script>

<section class="controlled-demo" aria-label="受控模式演示">
  <h2>受控模式演示（外部状态为唯一事实源）</h2>
  <p>
    外部源：<code>{storeSource ? 'Readable store' : 'boolean'}</code>；
    外部值：<code>{$isDark ? 'dark' : 'light'}</code>；
    回调：<code>{lastCallback}</code>
  </p>
  <div class="presets">
    <button class="chip" {@attach attachTrigger} onclick={toggleTheme} data-testid="controlled-toggle">
      {$isDark ? '🌙 当前暗（受控）' : '☀️ 当前亮（受控）'} · 点击走 toggleTheme
    </button>
    <button
      class="chip"
      onclick={() => {
        dark = !dark
        externalStore.set(dark)
        document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
      }}
    >
      外部独立翻转布尔 isDark
    </button>
    <button
      class={['chip', { active: storeSource }]}
      onclick={() => {
        storeSource = !storeSource
      }}
    >
      切换为 {storeSource ? 'boolean 源' : 'store 源'}
    </button>
    <button
      class={['chip', { active: rejectUpdate }]}
      onclick={() => {
        rejectUpdate = !rejectUpdate
      }}
    >
      {rejectUpdate ? '已开启：onChange 空操作（拒绝更新）' : '开启 onChange 空操作'}
    </button>
    <button
      class={['chip', { active: throwError }]}
      onclick={() => {
        throwError = !throwError
      }}
    >
      {throwError ? '已开启：onChange 抛错' : '开启 onChange 抛错'}
    </button>
  </div>
  <p class="note">
    开启「拒绝更新」或「抛错」后点击受控按钮：按钮文案与外部值保持不变（不乐观误显）；抛错时 latest finished 会 reject（下方显示）。
  </p>
  {#await $finished}
    <p class="note">转场进行中…</p>
  {:then}
    <p class="note">上一轮 finished 已结算</p>
  {:catch err}
    <p class="note">上一轮 finished reject：{err instanceof Error ? err.message : String(err)}{lastError}</p>
  {/await}
</section>
