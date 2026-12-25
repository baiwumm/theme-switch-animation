<script setup lang="ts">
// 组件内零 import，依赖 theme-switch-animation/nuxt 模块的自动导入
const { triggerRef, toggleTheme, isDark } = useThemeAnimation<HTMLButtonElement>({
  animationType: ThemeAnimationType.RIPPLE,
})

const setTrigger = (el: unknown) => {
  triggerRef.value = (el as HTMLButtonElement | null) ?? null
}
</script>

<template>
  <button :ref="setTrigger" @click="toggleTheme">
    {{ isDark ? '🌙' : '☀️' }}
  </button>
</template>
