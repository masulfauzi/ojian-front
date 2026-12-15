<script setup>
import { ref, useId } from 'vue'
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
   * Kosong = bilangan bulat: pemisah dan angka sesudahnya diabaikan agar 1.2 tidak menjadi 12.
   */
  maxFractionDigits: { type: Number, default: undefined },
  hint: { type: String, default: '' },
  required: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})

const id = useId()
const { value, errorMessage, handleBlur } = useField(() => props.name)

function dotToComma(event) {
  if (event.key !== '.') return
  event.preventDefault()
  event.stopPropagation()
  event.target.dispatchEvent(
    new KeyboardEvent('keypress', { key: ',', code: 'Comma', bubbles: true, cancelable: true }),
  )
}

// ---- Bilangan bulat ----
const SEPARATOR = /[.,]/
// Pemisah baru saja diketik: angka berikutnya adalah pecahan yang diabaikan, sampai pengguna
// menghapus, memindah kursor, atau meninggalkan isian.
const afterSeparator = ref(false)
let kept = ''

/** true bila teks yang diketik harus diabaikan. */
function ignoresTyped(input, text) {
  if (SEPARATOR.test(text)) {
    afterSeparator.value = true
    kept = input.value
    return true
  }
  // Teks terpilih diganti seluruhnya: isian baru, bukan lanjutan pecahan.
  if (input.selectionStart !== input.selectionEnd) afterSeparator.value = false
  return afterSeparator.value && /\d/.test(text)
}

function block(event) {
  event.preventDefault()
  event.stopPropagation()
}

function onKeypress(event) {
  if (props.maxFractionDigits) dotToComma(event)
  else if (ignoresTyped(event.target, event.key)) block(event)
}

function onKeydown(event) {
  if (/^(Backspace|Delete|Arrow.*|Home|End|Enter)$/.test(event.key)) afterSeparator.value = false
}

// Papan ketik ponsel bisa mengisi teks tanpa keypress.
function onBeforeInput(event) {
  if (props.maxFractionDigits || !event.data) return
  if (event.cancelable && ignoresTyped(event.target, event.data)) block(event)
}

function onInput(event) {
  if (props.maxFractionDigits) return
  const { target } = event
  if (SEPARATOR.test(target.value)) {
    afterSeparator.value = true
    kept = target.value.split(SEPARATOR)[0]
    target.value = kept
  } else if (afterSeparator.value && target.value.length > kept.length) {
    target.value = kept
  }
}

const resetSeparator = () => (afterSeparator.value = false)

function onPaste(event) {
  if (props.disabled) return
  const text = event.clipboardData?.getData('text')?.trim() ?? ''
  if (props.maxFractionDigits) pasteDecimal(event, text)
  else if (SEPARATOR.test(text)) {
    // 1.200 bisa berarti seribu dua ratus atau 1,2: tolak, jangan menebak.
    block(event)
    afterSeparator.value = true
    kept = event.target.value
  }
}

/** Tempelan bertitik (mis. 2.5 dari Excel): InputNumber membacanya sebagai pemisah ribuan. */
function pasteDecimal(event, text) {
  if (!/^\d+\.\d+$/.test(text)) return
  block(event)
  const number = Number(Number(text).toFixed(props.maxFractionDigits))
  value.value = Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, number))
}
</script>

<template>
  <FormField
    :id="id"
    :label="label"
    :error="errorMessage"
    :hint="afterSeparator ? 'Hanya bilangan bulat, tanpa koma atau titik.' : hint"
    :required="required"
  >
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
      @keypress.capture="onKeypress"
      @keydown.capture="onKeydown"
      @beforeinput.capture="onBeforeInput"
      @input.capture="onInput"
      @pointerdown.capture="resetSeparator"
      @focusin="resetSeparator"
      @paste.capture="onPaste"
      @blur="handleBlur"
    />
  </FormField>
</template>
