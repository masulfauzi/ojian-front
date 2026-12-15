<script setup>
import { watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import FormInputNumber from '@/shared/components/form/FormInputNumber.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import FormSelect from '@/shared/components/form/FormSelect.vue'
import FormSwitch from '@/shared/components/form/FormSwitch.vue'
import FormTextarea from '@/shared/components/form/FormTextarea.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { SCOPES } from '../constants'
import { docTypeSchema } from '../schemas/learningdoc.schema'

const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** null = tambah */
  docType: { type: Object, default: null },
  /** Urutan bawaan untuk jenis baru. */
  nextOrder: { type: Number, default: 10 },
  submit: { type: Function, required: true },
})

const scopeOptions = SCOPES.map((s) => ({ value: s.value, label: `${s.label}: ${s.hint}` }))
const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(docTypeSchema) })
// 409: kode dipakai jenis lain, atau satuan diubah padahal sudah ada pengumpulan (IN_USE).
const applyServerErrors = useServerErrors(form, {
  statusFields: { 409: (error) => (error.code === 'IN_USE' ? 'scope' : 'code') },
})

watch(visible, (open) => {
  if (!open) return
  const t = props.docType
  form.resetForm({
    values: {
      code: t?.code ?? '',
      name: t?.name ?? '',
      description: t?.description ?? '',
      scope: t?.scope ?? 'subject',
      isRequired: t?.isRequired ?? true,
      sortOrder: t?.sortOrder ?? props.nextOrder,
      isActive: t?.isActive ?? true,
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
    :header="docType ? 'Ubah jenis perangkat' : 'Tambah jenis perangkat'"
    :style="{ width: 'min(36rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="doc-type-form" class="form-stack" novalidate @submit="onSubmit">
      <div class="form-grid">
        <FormInputText name="code" label="Kode" placeholder="MODUL_AJAR" required />
        <FormInputNumber name="sortOrder" label="Urutan" :min="0" :max="1000" :step="10" required />
      </div>
      <FormInputText name="name" label="Nama" placeholder="Modul Ajar" required />
      <FormTextarea name="description" label="Keterangan" :rows="2" />
      <FormSelect name="scope" label="Satuan" :options="scopeOptions" required />
      <div class="form-grid">
        <FormSwitch
          name="isRequired"
          label="Kewajiban"
          on-label="Wajib"
          off-label="Opsional"
          hint="Yang opsional tidak dihitung di rekap kelengkapan."
        />
        <FormSwitch
          name="isActive"
          label="Status"
          hint="Jenis nonaktif tidak diminta di semester mana pun."
        />
      </div>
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
          form="doc-type-form"
          :label="docType ? 'Simpan' : 'Tambah'"
          icon="pi pi-check"
          :loading="form.isSubmitting.value"
          :disabled="form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
