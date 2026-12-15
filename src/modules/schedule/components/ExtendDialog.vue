<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import { useNotify } from '@/shared/composables/useNotify'
import { formatDate } from '@/shared/utils/format'
import { timezoneAbbr } from '@/shared/constants/timezones'
import {
  formatZoned,
  fromZonedInput,
  parseWallClockText,
  toZonedInput,
} from '@/shared/utils/zonedTime'

import { fromISODate } from '@/shared/utils/date'
import { getEvent } from '@/modules/examevent'
import { eventBounds, eventRangeText } from '../utils/eventWindow'

// Perpanjang waktu tutup jadwal (tetap di dalam rentang event); deadline pengerjaan berjalan dihitung ulang server.
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  schedule: { type: Object, required: true },
  schoolId: { type: String, default: null },
  submit: { type: Function, required: true },
})
const notify = useNotify()

const value = ref(null)
const error = ref('')
const saving = ref(false)
const event = ref(null)
const maxDate = computed(() => {
  const date = fromISODate(event.value?.endsOn)
  date?.setHours(23, 59)
  return date ?? undefined
})

watch(visible, async (open) => {
  if (!open) return
  // Usul awal: +30 menit dari waktu tutup sekarang.
  value.value = toZonedInput(
    Date.parse(props.schedule.endsAt) + 30 * 60000,
    props.schedule.timezone,
  )
  error.value = ''
  // Batas event hanya bantuan tampilan; backend tetap memeriksa.
  event.value = await getEvent(props.schedule.examEventId, { schoolId: props.schoolId }).catch(
    () => null,
  )
})

// Ketikan manual diparse sendiri (DatePicker PrimeVue gagal mem-parse jam 24-jam); teks diambil
// dari event input karena saat blur isi input sudah dikembalikan ke nilai lama.
let typedText = null
const onInput = (event) => (typedText = event?.target?.value ?? null)
function onBlur() {
  const typed = parseWallClockText(typedText)
  typedText = null
  if (typed) value.value = typed
}

async function save() {
  const iso = fromZonedInput(value.value, props.schedule.timezone)
  if (!iso || Date.parse(iso) <= Date.parse(props.schedule.endsAt)) {
    error.value = 'Harus setelah waktu tutup saat ini'
    return
  }
  if (event.value && Date.parse(iso) > eventBounds(event.value).to) {
    error.value = `Harus di dalam rentang event (${eventRangeText(event.value)})`
    return
  }
  saving.value = true
  try {
    await props.submit(iso)
    visible.value = false
  } catch (err) {
    error.value = err.fieldErrors?.endsAt ?? err.fieldErrors?.startsAt ?? ''
    if (!error.value) notify.error(err)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Perpanjang jadwal"
    :style="{ width: 'min(26rem, calc(100vw - 2rem))' }"
    modal
  >
    <div class="form-stack">
      <p class="text-muted">
        Ditutup saat ini: <strong>{{ formatZoned(schedule.endsAt, schedule.timezone) }}</strong>
      </p>
      <div class="form-field">
        <label class="form-field__label" for="extend-ends"
          >Ditutup baru ({{ timezoneAbbr(schedule.timezone) }})</label
        >
        <DatePicker
          v-model="value"
          input-id="extend-ends"
          date-format="dd/mm/yy"
          hour-format="24"
          show-time
          show-icon
          icon-display="input"
          :max-date="maxDate"
          :invalid="!!error"
          fluid
          @input="onInput"
          @blur="onBlur"
        />
        <small v-if="error" class="form-field__error" role="alert">{{ error }}</small>
        <small v-else class="form-field__hint"
          >Siswa yang sedang mengerjakan dengan batas keras ikut mendapat waktu lebih.{{
            event ? ` Event berakhir ${formatDate(event.endsOn)}.` : ''
          }}</small
        >
      </div>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <Button label="Batal" severity="secondary" outlined @click="visible = false" />
        <Button label="Perpanjang" icon="pi pi-clock" :loading="saving" @click="save" />
      </div>
    </template>
  </Dialog>
</template>
