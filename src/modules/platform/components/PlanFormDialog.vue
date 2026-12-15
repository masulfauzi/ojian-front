<script setup>
import { computed, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import FormInputNumber from '@/shared/components/form/FormInputNumber.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import FormSelect from '@/shared/components/form/FormSelect.vue'
import FormSwitch from '@/shared/components/form/FormSwitch.vue'
import FormTextarea from '@/shared/components/form/FormTextarea.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { PAID_PRODUCTS } from '../constants'
import { planSchema } from '../schemas/platform.schema'
import {
  RULE_FLAT,
  RULE_STUDENTS,
  activationNotice,
  billExamples,
  describeRule,
  rulesFor,
} from '../utils/plans'

const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** null = tambah */
  plan: { type: Object, default: null },
  plans: { type: Array, default: () => [] },
  /** async (values) → void; melempar ApiError. */
  submit: { type: Function, required: true },
})

const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(planSchema) })
const applyServerErrors = useServerErrors(form)

watch(
  visible,
  (open) => {
    if (!open) return
    const p = props.plan
    form.resetForm({
      values: {
        product: p?.product ?? 'admin',
        code: p?.code ?? '',
        name: p?.name ?? '',
        description: p?.description ?? '',
        price: p?.price ?? null,
        quantity: p?.limits.quantity ?? RULE_FLAT,
        minQuantity: p?.limits.min_quantity ?? 0,
        // Paket baru tidak langsung aktif bila produknya sudah punya paket aktif.
        isActive: p?.isActive ?? !props.plans.some((x) => x.product === 'admin' && x.isActive),
      },
    })
  },
  { immediate: true },
)

const rules = computed(() => rulesFor(form.values.product))
// Produk berganti: aturan yang tidak berlaku diganti dengan aturan pertamanya.
watch(
  () => form.values.product,
  () => {
    if (!rules.value.some((r) => r.value === form.values.quantity))
      form.setFieldValue('quantity', rules.value[0].value)
  },
)

const effect = computed(
  () =>
    describeRule({ quantity: form.values.quantity, min_quantity: form.values.minQuantity }).effect,
)
const examples = computed(() => billExamples(form.values))
const notice = computed(() =>
  activationNotice(props.plans, {
    id: props.plan?.id,
    product: form.values.product,
    isActive: form.values.isActive,
  }),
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
    :header="plan ? 'Ubah paket' : 'Tambah paket'"
    :style="{ width: 'min(40rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="plan-form" class="form-stack" novalidate @submit="onSubmit">
      <div class="form-grid">
        <FormSelect
          name="product"
          label="Produk"
          :options="PAID_PRODUCTS"
          :disabled="Boolean(plan)"
          :hint="plan ? 'Produk paket tidak dapat diubah.' : ''"
          required
        />
        <FormInputText name="code" label="Kode" placeholder="learning-semester" required />
      </div>
      <FormInputText name="name" label="Nama" placeholder="Pembelajaran per Semester" required />
      <FormTextarea name="description" label="Keterangan" :rows="2" />
      <div class="form-grid">
        <FormInputNumber name="price" label="Harga (Rp)" :min="0" required />
        <FormSelect name="quantity" label="Cara menghitung tagihan" :options="rules" required />
        <FormInputNumber
          v-if="form.values.quantity === RULE_STUDENTS"
          name="minQuantity"
          label="Minimal siswa ditagih"
          :min="0"
          hint="0 = tanpa batas minimal."
        />
      </div>
      <Message severity="info" :closable="false" data-testid="plan-effect">
        <p>{{ effect }}</p>
        <ul v-if="examples.length" class="plain-list" data-testid="plan-examples">
          <li v-for="text in examples" :key="text">{{ text }}</li>
        </ul>
      </Message>
      <FormSwitch name="isActive" label="Status" />
      <Message v-if="notice" severity="warn" :closable="false" data-testid="plan-notice">
        {{ notice }}
      </Message>
      <p v-if="plan" class="text-muted">
        Perubahan berlaku untuk tagihan berikutnya. Invoice yang sudah terbit dan event yang sudah
        diajukan tetap memakai harga lama.
      </p>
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
          form="plan-form"
          :label="plan ? 'Simpan' : 'Tambah'"
          icon="pi pi-check"
          data-testid="plan-submit"
          :loading="form.isSubmitting.value"
          :disabled="form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
