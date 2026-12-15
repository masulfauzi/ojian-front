<script setup>
import { computed } from 'vue'
import Tag from 'primevue/tag'
import { INVOICE_STATUSES } from '../constants'
import { isOverdue } from '../utils/subscription'

const props = defineProps({
  invoice: { type: Object, required: true },
})

const info = computed(() => {
  if (isOverdue(props.invoice)) return { label: 'Lewat jatuh tempo', severity: 'danger' }
  return (
    INVOICE_STATUSES.find((s) => s.value === props.invoice.status) ?? {
      label: props.invoice.status,
      severity: 'secondary',
    }
  )
})
</script>

<template>
  <Tag :value="info.label" :severity="info.severity" data-testid="invoice-status" />
</template>
