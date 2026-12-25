<script lang="ts">
  import { fromAction } from 'svelte/attachments'
  import { createThemeAnimation } from '../index'
  import type { CreateThemeAnimationOptions } from '../index'

  let {
    options = {},
    testId = 'toggle',
  }: { options?: CreateThemeAnimationOptions; testId?: string } = $props()

  // options 按引用交给适配层（切换时懒读），非响应式引用是刻意为之
  // svelte-ignore state_referenced_locally
  const { trigger, toggleTheme, isDark } = createThemeAnimation<HTMLButtonElement>(options)
  const attachTrigger = fromAction(trigger)
</script>

<button {@attach attachTrigger} onclick={toggleTheme} data-testid={testId}>{$isDark ? '🌙' : '☀️'}</button>
