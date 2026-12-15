<script setup>
import { ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import FormDatePicker from '@/shared/components/form/FormDatePicker.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import FormSelect from '@/shared/components/form/FormSelect.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { toISODate } from '@/shared/utils/date'
import { downloadBlob } from '@/shared/utils/download'
import { skSchema } from '../schemas/administration.schema'

/** Unduh lampiran SK. Penandatangan dan kota terisi dari pengaturan Administrasi. */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  semesterLabel: { type: String, default: '' },
  /** async () => pengaturan, atau null bila tidak berhak melihatnya. */
  loadSettings: { type: Function, required: true },
  /** async (isian) => { blob, filename } */
  download: { type: Function, required: true },
})

const FORMATS = [
  { value: 'pdf', label: 'PDF' },
  { value: 'xlsx', label: 'Excel (.xlsx)' },
]

const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(skSchema) })
const applyServerErrors = useServerErrors(form)
const loading = ref(false)

watch(visible, async (open) => {
  if (!open) return
  form.resetForm({
    values: {
      skNumber: '',
      skDate: toISODate(new Date()),
      principalName: '',
      principalNip: '',
      city: '',
      format: 'pdf',
    },
  })
  loading.value = true
  // Gagal memuat: backend tetap memakai pengaturan sekolah untuk isian yang kosong.
  const settings = await props.loadSettings().catch(() => null)
  loading.value = false
  if (!settings || !visible.value) return
  form.setFieldValue('principalName', settings.principalName)
  form.setFieldValue('principalNip', settings.principalNip)
  form.setFieldValue('city', settings.skCity)
})

const onSubmit = form.handleSubmit(async (values) => {
  try {
    const { blob, filename } = await props.download(values)
    downloadBlob(blob, filename)
    notify.success(`Berkas ${filename} diunduh`)
    visible.value = false
  } catch (error) {
    if (!applyServerErrors(error)) notify.error(error)
  }
})
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Unduh lampiran SK pembagian tugas"
    :style="{ width: 'min(36rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="sk-form" class="form-grid" novalidate @submit="onSubmit">
      <p class="form-grid__full text-muted">
        Semester {{ semesterLabel }}. Penandatangan atau kota yang dikosongkan diisi dari pengaturan
        sekolah.
      </p>
      <FormInputText
        name="skNumber"
        label="Nomor SK"
        placeholder="421.5/123/2026"
        hint="Kosong: dicetak sebagai titik-titik."
      />
      <FormDatePicker name="skDate" label="Tanggal SK" />
      <FormInputText name="principalName" label="Nama kepala sekolah" :disabled="loading" />
      <FormInputText name="principalNip" label="NIP kepala sekolah" :disabled="loading" />
      <FormInputText name="city" label="Kota penetapan" :disabled="loading" />
      <FormSelect name="format" label="Format" :options="FORMATS" required />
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
          form="sk-form"
          label="Unduh"
          icon="pi pi-download"
          :loading="form.isSubmitting.value"
          :disabled="loading || form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
