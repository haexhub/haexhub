<script setup lang="ts">
import DashboardView from '~/components/dashboard/DashboardView.vue'
import SignIn from '~/components/dashboard/SignIn.vue'

const { status } = useHaSession()
</script>

<template>
  <DashboardView v-if="status === 'signed-in'" />
  <SignIn v-else />
</template>
