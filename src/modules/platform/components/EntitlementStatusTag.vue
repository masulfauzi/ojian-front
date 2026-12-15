<script setup>
import { computed } from 'vue'
import Tag from 'primevue/tag'
import { entitlementStatusOf } from '../constants'

const props = defineProps({
  entitlement: { type: Object, required: true },
})
const info = computed(() => entitlementStatusOf(props.entitlement))
</script>

<template>
  <Tag :value="info.label" :severity="info.severity" />
</template>
