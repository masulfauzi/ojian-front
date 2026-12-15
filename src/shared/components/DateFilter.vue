<script setup>
import { computed } from 'vue'
import DatePicker from 'primevue/datepicker'
import { fromISODate, toISODate } from '@/shared/utils/date'

/** Filter tanggal pada daftar; nilai berupa 'YYYY-MM-DD' atau '' (bentuk query URL). */
const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, required: true },
  min: { type: String, default: '' },
  max: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])

const date = computed({
  get: () => fromISODate(props.modelValue),
  set: (value) => emit('update:modelValue', toISODate(value) ?? ''),
})
</script>

<template>
  <DatePicker
    v-model="date"
    class="toolbar__filter"
    :placeholder="label"
    :aria-label="label"
    :min-date="fromISODate(min) ?? undefined"
    :max-date="fromISODate(max) ?? undefined"
    :manual-input="false"
    date-format="dd/mm/yy"
    show-icon
    icon-display="input"
    show-button-bar
  />
</template>
