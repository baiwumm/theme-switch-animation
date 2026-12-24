<script lang="ts">
  import { get } from 'svelte/store'

  import { createThemeAnimation } from '../index'
  import type { CreateThemeAnimationOptions } from '../index'

  let { options = {} }: { options?: CreateThemeAnimationOptions } = $props()

  // options 按引用交给适配层（外部后续可就地修改 isDark / onChange 字段）
  // svelte-ignore state_referenced_locally
  const { trigger, toggleTheme, isDark, finished } = createThemeAnimation<HTMLButtonElement>(options)

  export function currentFinished(): Promise<void> {
    return get(finished)
  }
</script>

<button use:trigger onclick={toggleTheme} data-testid="toggle">{$isDark ? '🌙' : '☀️'}</button>
