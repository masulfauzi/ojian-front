<script setup>
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import AppNotices from './app/components/AppNotices.vue'
</script>

<template>
  <RouterView />
  <Toast position="top-right" />
  <AppNotices />
  <ConfirmDialog :style="{ width: 'min(28rem, calc(100vw - 2rem))' }" />
</template>
