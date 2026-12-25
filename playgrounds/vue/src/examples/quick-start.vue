<script setup lang="ts">
import { ThemeAnimationType, useThemeAnimation } from 'theme-switch-animation/vue'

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
