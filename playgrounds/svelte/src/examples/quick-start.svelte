<script lang="ts">
  import { fromAction } from 'svelte/attachments'
  import { ThemeAnimationType, createThemeAnimation } from 'theme-switch-animation/svelte'

  const { trigger, toggleTheme, isDark } = createThemeAnimation<HTMLButtonElement>({
    animationType: ThemeAnimationType.CIRCLE,
    reverse: 'auto',
  })

  const attachTrigger = fromAction(trigger)
</script>

<button {@attach attachTrigger} onclick={toggleTheme}>
  {$isDark ? '🌙' : '☀️'}
</button>
