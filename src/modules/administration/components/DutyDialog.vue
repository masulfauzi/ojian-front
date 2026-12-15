<script setup>
import { computed, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import FormInputNumber from '@/shared/components/form/FormInputNumber.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import FormSelect from '@/shared/components/form/FormSelect.vue'
import FormTextarea from '@/shared/components/form/FormTextarea.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { dutySchema } from '../schemas/administration.schema'
import { domainErrors } from '../utils/errors'

const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** null = tambah; objek tugas tambahan = ubah (guru dan jenis tidak dapat diubah). */
  duty: { type: Object, default: null },
  teacherOptions: { type: Array, default: () => [] },
  dutyTypes: { type: Array, default: () => [] },
  submit: { type: Function, required: true },
})

const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(dutySchema) })
const applyServerErrors = useServerErrors(form, domainErrors)

const teachers = computed(() => {
  const current = props.duty?.teacher
  return current && !props.teacherOptions.some((t) => t.value === current.id)
    ? [{ value: current.id, label: current.name }, ...props.teacherOptions]
    : props.teacherOptions
})
const types = computed(() =>
  props.dutyTypes
    .filter((t) => t.isActive || t.id === props.duty?.dutyTypeId)
    .map((t) => ({ value: t.id, label: t.name })),
)

watch(visible, (open) => {
  if (!open) return
  const d = props.duty
  form.resetForm({
    values: {
      teacherId: d?.teacher.id ?? null,
      dutyTypeId: d?.dutyTypeId ?? null,
      name: d?.name ?? '',
      equivalentHours: d?.equivalentHours ?? null,
      notes: d?.notes ?? '',
    },
  })
})

// Jenis dipilih: nama dan JP terisi dari preset, masih boleh diubah.
watch(
  () => form.values.dutyTypeId,
  (id) => {
    const type = !props.duty && props.dutyTypes.find((t) => t.id === id)
    if (!type) return
    form.setFieldValue('name', type.name)
    form.setFieldValue('equivalentHours', type.defaultEquivalentHours)
  },
)

const onSubmit = form.handleSubmit(async (values) => {
  try {
    await props.submit(values)
    visible.value = false
  } catch (error) {
    if (!applyServerErrors(error)) notify.error(error)
  }
})
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="duty ? 'Ubah tugas tambahan' : 'Tambah tugas tambahan'"
    :style="{ width: 'min(36rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="duty-form" class="form-grid" novalidate @submit="onSubmit">
      <FormSelect
        class="form-grid__full"
        name="teacherId"
        label="Guru"
        :options="teachers"
        placeholder="Pilih guru"
        :disabled="Boolean(duty)"
        filter
        required
      />
      <FormSelect
        class="form-grid__full"
        name="dutyTypeId"
        label="Jenis tugas"
        :options="types"
        placeholder="Tanpa jenis (isi sendiri)"
        :disabled="Boolean(duty)"
        show-clear
      />
      <FormInputText name="name" label="Nama tugas" placeholder="Wali Kelas X-1" required />
      <FormInputNumber
        name="equivalentHours"
        label="Setara JP per minggu"
        :min="0"
        :max="40"
        :step="0.5"
        :max-fraction-digits="1"
        required
      />
      <FormTextarea class="form-grid__full" name="notes" label="Catatan" :rows="2" />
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
          form="duty-form"
          :label="duty ? 'Simpan' : 'Tambah'"
          icon="pi pi-check"
          :loading="form.isSubmitting.value"
          :disabled="form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
