<script setup>
import { ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import FormInputNumber from '@/shared/components/form/FormInputNumber.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { settingsSchema } from '../schemas/administration.schema'

/** Ambang beban mengajar dan penandatangan SK. */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  canWrite: { type: Boolean, default: true },
  /** async () => pengaturan */
  load: { type: Function, required: true },
  submit: { type: Function, required: true },
})

const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(settingsSchema) })
const applyServerErrors = useServerErrors(form)
const loading = ref(false)

watch(visible, async (open) => {
  if (!open) return
  loading.value = true
  try {
    form.resetForm({ values: await props.load() })
  } catch (error) {
    // Tanpa nilai tersimpan, form kosong bisa menimpa pengaturan yang ada.
    notify.error(error)
    visible.value = false
  } finally {
    loading.value = false
  }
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
    header="Pengaturan beban mengajar dan SK"
    :style="{ width: 'min(36rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="admin-settings-form" class="form-grid" novalidate @submit="onSubmit">
      <FormInputNumber
        name="minWeeklyHours"
        label="Batas bawah (JP/minggu)"
        :min="0"
        :max="80"
        :disabled="loading || !canWrite"
        required
      />
      <FormInputNumber
        name="maxWeeklyHours"
        label="Batas atas (JP/minggu)"
        :min="1"
        :max="80"
        :disabled="loading || !canWrite"
        required
      />
      <FormInputText
        name="principalName"
        label="Nama kepala sekolah"
        :disabled="loading || !canWrite"
      />
      <FormInputText
        name="principalNip"
        label="NIP kepala sekolah"
        :disabled="loading || !canWrite"
      />
      <FormInputText
        name="skCity"
        label="Kota penetapan SK"
        hint="Kosong: memakai kota di data sekolah."
        :disabled="loading || !canWrite"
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
          form="admin-settings-form"
          label="Simpan"
          icon="pi pi-check"
          :loading="form.isSubmitting.value"
          :disabled="loading || !canWrite || form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
