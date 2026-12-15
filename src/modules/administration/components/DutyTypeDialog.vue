<script setup>
import { watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import FormInputNumber from '@/shared/components/form/FormInputNumber.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import FormSwitch from '@/shared/components/form/FormSwitch.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { dutyTypeSchema } from '../schemas/administration.schema'

const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** null = tambah; objek jenis tugas = ubah. */
  dutyType: { type: Object, default: null },
  submit: { type: Function, required: true },
})

const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(dutyTypeSchema) })
// 409: nama sudah dipakai.
const applyServerErrors = useServerErrors(form, { statusFields: { 409: 'name' } })

watch(visible, (open) => {
  if (!open) return
  const { name, defaultEquivalentHours, isActive } = props.dutyType ?? {}
  form.resetForm({
    values: {
      name: name ?? '',
      defaultEquivalentHours: defaultEquivalentHours ?? null,
      isActive: isActive ?? true,
    },
  })
})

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
    :header="dutyType ? 'Ubah jenis tugas' : 'Tambah jenis tugas'"
    :style="{ width: 'min(30rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="duty-type-form" class="form-stack" novalidate @submit="onSubmit">
      <FormInputText name="name" label="Nama" placeholder="Wali Kelas" required />
      <FormInputNumber
        name="defaultEquivalentHours"
        label="Setara JP per minggu"
        :min="0"
        :max="40"
        :step="0.5"
        :max-fraction-digits="1"
        :hint="dutyType ? 'Tugas yang sudah ditetapkan tidak ikut berubah.' : ''"
        required
      />
      <FormSwitch
        name="isActive"
        label="Status"
        hint="Jenis nonaktif tidak bisa dipilih untuk tugas baru."
      />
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
          form="duty-type-form"
          :label="dutyType ? 'Simpan' : 'Tambah'"
          icon="pi pi-check"
          :loading="form.isSubmitting.value"
          :disabled="form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
