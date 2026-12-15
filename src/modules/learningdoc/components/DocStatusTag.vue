<script setup>
import { computed } from 'vue'
import Tag from 'primevue/tag'
import { statusView } from '../utils/obligations'

const props = defineProps({
  /** pending | submitted | revision | approved */
  status: { type: String, required: true },
  fileCount: { type: Number, default: 0 },
})
const view = computed(() => statusView(props))
</script>

<template>
  <Tag :value="view.label" :icon="view.icon" :severity="view.severity" />
</template>
