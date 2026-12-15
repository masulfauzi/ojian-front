<script setup>
import { computed } from 'vue'
import Tag from 'primevue/tag'
import { LOAD_STATUSES } from '../constants'

/** Penanda total beban guru terhadap ambang sekolah. */
const props = defineProps({
  /** below | ok | above */
  status: { type: String, default: '' },
})
const info = computed(() => LOAD_STATUSES.find((s) => s.value === props.status))
</script>

<template>
  <Tag v-if="info" :value="info.label" :icon="info.icon" :severity="info.severity" />
</template>
