<script setup lang="ts">
const { t } = useI18n()
const { status, unreachableUrl, signInError, signIn } = useHaSession()
const busy = computed(() => status.value === 'signing-in')
</script>

<template>
  <div class="mx-auto flex w-full max-w-sm flex-col gap-4 p-6">
    <ShadcnAlert v-if="unreachableUrl" variant="warning">
      {{ t('signIn.unreachable', { url: unreachableUrl }) }}
    </ShadcnAlert>
    <ShadcnAlert v-if="signInError" variant="warning">{{ t(`signIn.${signInError}`) }}</ShadcnAlert>
    <ShadcnButton :disabled="busy" @click="signIn()">{{ t('signIn.button') }}</ShadcnButton>
  </div>
</template>
