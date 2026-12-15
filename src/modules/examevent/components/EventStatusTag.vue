<script setup>
import { computed } from 'vue'
import Tag from 'primevue/tag'
import { eventStatusOf } from '../constants'

const props = defineProps({
  status: { type: String, required: true },
})

const info = computed(() => eventStatusOf(props.status))
</script>

<template>
  <Tag :value="info.label" :severity="info.severity" :icon="info.icon" />
</template>
