<script setup lang="ts">
const { t } = useI18n()
const { $haConfig } = useNuxtApp()
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="flex items-center justify-between gap-3 border-b px-4 py-3">
      <span class="text-lg font-semibold">haexhub</span>
      <ShadcnButton as="a" variant="ghost" size="sm" :href="$haConfig.haUrl" target="_blank" rel="noopener noreferrer">
        {{ t('header.openHomeAssistant') }}
      </ShadcnButton>
    </header>
    <main class="mx-auto w-full max-w-7xl flex-1">
      <slot />
    </main>
  </div>
</template>
