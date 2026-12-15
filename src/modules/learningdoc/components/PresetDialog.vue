<script setup>
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import RadioButton from 'primevue/radiobutton'
import { useNotify } from '@/shared/composables/useNotify'
import { PRESETS } from '../constants'

const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** async (preset) => { created, skipped } */
  apply: { type: Function, required: true },
})

const notify = useNotify()
const preset = ref(PRESETS[0].value)
const saving = ref(false)
watch(visible, (open) => open && (preset.value = PRESETS[0].value))

async function run() {
  saving.value = true
  try {
    const { created, skipped } = await props.apply(preset.value)
    const note = skipped.length ? `, ${skipped.length} dilewati karena kodenya sudah ada` : ''
    notify.success(`${created.length} jenis perangkat ditambahkan${note}`)
    visible.value = false
  } catch (error) {
    notify.error(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Muat preset jenis perangkat"
    :style="{ width: 'min(32rem, calc(100vw - 2rem))' }"
    :closable="!saving"
    modal
  >
    <div class="form-stack" role="radiogroup" aria-label="Preset">
      <label v-for="p in PRESETS" :key="p.value" class="doc-preset">
        <RadioButton v-model="preset" name="preset" :value="p.value" :disabled="saving" />
        <span>
          <strong>{{ p.label }}</strong>
          <span class="text-muted">{{ p.types }}</span>
        </span>
      </label>
      <p class="text-muted">
        Jenis yang kodenya sudah ada tidak diubah. Setelah dimuat, semuanya bisa disesuaikan.
      </p>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <Button
          label="Batal"
          severity="secondary"
          outlined
          :disabled="saving"
          @click="visible = false"
        />
        <Button
          label="Muat"
          icon="pi pi-check"
          :loading="saving"
          :disabled="saving"
          data-testid="preset-apply"
          @click="run"
        />
      </div>
    </template>
  </Dialog>
</template>
