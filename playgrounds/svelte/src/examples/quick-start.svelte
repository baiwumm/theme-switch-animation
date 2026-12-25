<script lang="ts">
  import { ThemeAnimationType, createThemeAnimation } from 'theme-switch-animation/svelte'

  const { trigger, toggleTheme, isDark } = createThemeAnimation<HTMLButtonElement>({
    animationType: ThemeAnimationType.CIRCLE,
    reverse: 'auto',
  })
</script>

<button use:trigger onclick={toggleTheme}>
  {$isDark ? '🌙' : '☀️'}
</button>
