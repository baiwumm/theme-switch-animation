<script lang="ts">
  import { ThemeAnimationType, createThemeAnimation } from 'theme-switch-animation/svelte'

  const { trigger, toggleTheme, isDark } = createThemeAnimation({
    animationType: ThemeAnimationType.CIRCLE,
    reverse: 'auto',
  })
</script>

<button use:trigger on:click={toggleTheme}>
  {$isDark ? '🌙' : '☀️'}
</button>
