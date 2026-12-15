<script setup>
import { computed, ref, watch } from 'vue'
import { useField, useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import FormDatePicker from '@/shared/components/form/FormDatePicker.vue'
import FormField from '@/shared/components/form/FormField.vue'
import FormSelect from '@/shared/components/form/FormSelect.vue'
import FormTextarea from '@/shared/components/form/FormTextarea.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { toISODate } from '@/shared/utils/date'
import { formatDate } from '@/shared/utils/format'
import { useAcademicCalendar } from '@/modules/academic'
import { SchoolSelect } from '@/modules/school'
import { grantEntitlement } from '../api/finance.api'
import { PAID_PRODUCTS } from '../constants'
import { grantSchema } from '../schemas/platform.schema'

/** Langganan manual: langsung aktif tanpa invoice (kompensasi, sekolah percontohan). */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** Sekolah terpilih saat dialog dibuka. */
  initialSchool: { type: String, default: null },
})
const emit = defineEmits(['granted'])

const MODES = [
  { value: 'semester', label: 'Satu semester' },
  { value: 'range', label: 'Rentang tanggal' },
]
// Ujian dibayar per event, jadi tidak bisa diberikan sebagai langganan.
const productOptions = PAID_PRODUCTS.filter((p) => p.value !== 'exam')

const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(grantSchema) })
const applyServerErrors = useServerErrors(form)
const { value: schoolId, errorMessage: schoolError } = useField('schoolId')
const { value: mode } = useField('mode')

const scopeId = ref(null)
watch(schoolId, (id) => {
  scopeId.value = id ?? null
  form.setFieldValue('semesterId', null, false)
})
const calendar = useAcademicCalendar(
  scopeId,
  computed(() => Boolean(scopeId.value)),
)
const semesterOptions = computed(() =>
  calendar.semesters.value.map((s) => ({ value: s.id, label: s.label })),
)
const semester = computed(() => calendar.semesterOf(form.values.semesterId))
// Semester aktif terpilih otomatis.
watch(calendar.activeSemester, (active) => {
  if (active && !form.values.semesterId) form.setFieldValue('semesterId', active.id, false)
})

watch(
  visible,
  (open) => {
    if (!open) return
    form.resetForm({
      values: {
        schoolId: props.initialSchool,
        product: 'admin',
        mode: 'semester',
        semesterId: calendar.activeSemester.value?.id ?? null,
        validFrom: '',
        validUntil: '',
        notes: '',
      },
    })
  },
  { immediate: true },
)

const period = computed(() => {
  const [from, until] =
    mode.value === 'semester'
      ? [semester.value?.startDate, semester.value?.endDate]
      : [form.values.validFrom, form.values.validUntil]
  return from && until ? { from, until, ended: until < toISODate(new Date()) } : null
})

const onSubmit = form.handleSubmit(async (values) => {
  try {
    const granted = await grantEntitlement(values)
    visible.value = false
    emit('granted', granted)
  } catch (error) {
    if (!applyServerErrors(error)) notify.error(error)
  }
})
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Beri langganan manual"
    :style="{ width: 'min(34rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="grant-form" class="form-stack" novalidate @submit="onSubmit">
      <FormField id="grant-school" label="Sekolah" :error="schoolError" required>
        <SchoolSelect v-model="schoolId" input-id="grant-school" :invalid="Boolean(schoolError)" />
      </FormField>
      <FormSelect name="product" label="Produk" :options="productOptions" required />
      <SelectButton
        v-model="mode"
        :options="MODES"
        option-label="label"
        option-value="value"
        :allow-empty="false"
        aria-label="Masa berlaku"
      />
      <FormSelect
        v-if="mode === 'semester'"
        name="semesterId"
        label="Semester"
        :options="semesterOptions"
        :disabled="!schoolId || calendar.loading.value"
        :hint="
          schoolId && !calendar.loading.value && !semesterOptions.length
            ? 'Sekolah ini belum punya semester. Pakai rentang tanggal.'
            : ''
        "
        required
      />
      <div v-else class="form-grid">
        <FormDatePicker name="validFrom" label="Mulai" required />
        <FormDatePicker
          name="validUntil"
          label="Sampai"
          :min-date="form.values.validFrom || null"
          hint="Tanggal ini masih termasuk."
          required
        />
      </div>
      <FormTextarea
        name="notes"
        label="Catatan"
        placeholder="Mis. sekolah percontohan, kompensasi gangguan"
      />
      <Message
        v-if="period"
        :severity="period.ended ? 'warn' : 'info'"
        :closable="false"
        data-testid="grant-effect"
      >
        <template v-if="period.ended">
          Masa berlaku ini sudah berakhir {{ formatDate(period.until) }}. Produk tidak akan aktif.
        </template>
        <template v-else>
          Berlaku {{ formatDate(period.from) }} sampai {{ formatDate(period.until) }} tanpa invoice
          dan tanpa pembayaran.
        </template>
      </Message>
    </form>
    <template #footer>
      <div class="dialog-footer">
        <Button
          label="Batal"
          severity="secondary"
          outlined
          :disabled="form.isSubmitting.value"
          @click="visible = false"
        />
        <Button
          type="submit"
          form="grant-form"
          label="Beri langganan"
          icon="pi pi-check"
          data-testid="grant-submit"
          :loading="form.isSubmitting.value"
          :disabled="form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
