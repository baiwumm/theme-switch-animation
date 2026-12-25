<script lang="ts">
  import { get } from 'svelte/store'
  import { fromAction } from 'svelte/attachments'
  import { createThemeAnimation } from '../index'

  const { trigger, toggleTheme, isDark, finished } = createThemeAnimation<HTMLButtonElement>()
  const attachTrigger = fromAction(trigger)

  /** 测试探针：读取最近一轮切换的 finished Promise */
  export function currentFinished(): Promise<void> {
    return get(finished)
  }
</script>

<button {@attach attachTrigger} onclick={toggleTheme} data-testid="toggle">{$isDark ? '🌙' : '☀️'}</button>
