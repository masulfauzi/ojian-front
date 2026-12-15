<script setup>
import { useId } from 'vue'
import { useField } from 'vee-validate'
import InputNumber from 'primevue/inputnumber'
import FormField from './FormField.vue'

const props = defineProps({
  name: { type: String, required: true },
  label: { type: String, default: '' },
  min: { type: Number, default: undefined },
  max: { type: Number, default: undefined },
  step: { type: Number, default: 1 },
  /**
   * Isian desimal dengan paling banyak sekian angka di belakang koma. Format selalu Indonesia
   * (koma), bukan mengikuti peramban; titik yang diketik dianggap koma agar 1.5 tidak menjadi 15.
   */
  maxFractionDigits: { type: Number, default: undefined },
  hint: { type: String, default: '' },
  required: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})

const id = useId()
const { value, errorMessage, handleBlur } = useField(() => props.name)

function dotToComma(event) {
  if (!props.maxFractionDigits || event.key !== '.') return
  event.preventDefault()
  event.stopPropagation()
  event.target.dispatchEvent(
    new KeyboardEvent('keypress', { key: ',', code: 'Comma', bubbles: true, cancelable: true }),
  )
}

/** Tempelan bertitik (mis. 2.5 dari Excel): InputNumber membacanya sebagai pemisah ribuan. */
function pasteDecimal(event) {
  if (!props.maxFractionDigits || props.disabled) return
  const text = event.clipboardData?.getData('text')?.trim() ?? ''
  if (!/^\d+\.\d+$/.test(text)) return
  event.preventDefault()
  event.stopPropagation()
  const number = Number(Number(text).toFixed(props.maxFractionDigits))
  value.value = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, number))
}
</script>

<template>
  <FormField :id="id" :label="label" :error="errorMessage" :hint="hint" :required="required">
    <InputNumber
      v-model="value"
      :input-id="id"
      :min="min"
      :max="max"
      :step="step"
      :max-fraction-digits="maxFractionDigits"
      :locale="maxFractionDigits ? 'id-ID' : undefined"
      :disabled="disabled"
      :invalid="!!errorMessage"
      :use-grouping="false"
      show-buttons
      fluid
      @keypress.capture="dotToComma"
      @paste.capture="pasteDecimal"
      @blur="handleBlur"
    />
  </FormField>
</template>
