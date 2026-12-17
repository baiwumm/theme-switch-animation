<script lang="ts">
  import { createThemeAnimation, ThemeAnimationType } from '../index'

  let { onChangeSpy }: { onChangeSpy?: (next: boolean) => void } = $props()

  let dark = $state(false)

  // 受控宿主：外部主题状态在 Svelte 侧（$state），onChange 回写并同步 html class。
  // options 用 getter 暴露 isDark——适配层每次切换时懒读，拿到最新值。
  const options = {
    animationType: ThemeAnimationType.CIRCLE,
    darkClassName: 'dark',
    get isDark() {
      return dark
    },
    onChange: (next: boolean) => {
      onChangeSpy?.(next)
      dark = next
      document.documentElement.classList.toggle('dark', next)
    },
  }

  const { trigger, toggleTheme, isDark } = createThemeAnimation<HTMLButtonElement>(options)
</script>

<button use:trigger onclick={toggleTheme} data-testid="toggle">{$isDark ? '🌙' : '☀️'}</button>
