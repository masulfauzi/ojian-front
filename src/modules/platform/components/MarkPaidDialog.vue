<script setup>
import { computed, ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import FormDateTimePicker from '@/shared/components/form/FormDateTimePicker.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import FormTextarea from '@/shared/components/form/FormTextarea.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { formatRupiah } from '@/shared/utils/format'
import { toZonedISO } from '@/shared/utils/zonedTime'
import { listPlatformEntitlements, markInvoicePaid } from '../api/finance.api'
import { markPaidSchema } from '../schemas/platform.schema'
import { paidEffect, zoneOf } from '../utils/invoices'

const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  invoice: { type: Object, required: true },
})
const emit = defineEmits(['paid', 'failed'])

const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(markPaidSchema) })
// 409 juga dipakai untuk invoice yang sudah void; hanya bukti ganda yang milik isian.
const applyServerErrors = useServerErrors(form, {
  statusFields: { 409: (error) => (error.message.includes('provider_ref') ? 'providerRef' : null) },
})

const zone = computed(() => zoneOf(props.invoice.issuedAt))
// Langganan yang akan aktif; gagal dimuat → uraian dari rincian invoice.
const entitlement = ref(null)
const effect = computed(() => paidEffect(props.invoice, entitlement.value))

async function loadEntitlement() {
  entitlement.value = null
  if (props.invoice.kind !== 'subscription') return
  const { items } = await listPlatformEntitlements({
    schoolId: props.invoice.schoolId,
    status: 'pending',
    limit: 100,
  }).catch(() => ({ items: [] }))
  entitlement.value = items.find((e) => e.id === props.invoice.refId) ?? null
}

watch(
  visible,
  (open) => {
    if (!open) return
    form.resetForm({
      values: {
        paidAt: toZonedISO(new Date().toISOString(), zone.value),
        providerRef: '',
        notes: '',
      },
    })
    loadEntitlement()
  },
  { immediate: true },
)

const onSubmit = form.handleSubmit(async (values) => {
  try {
    const invoice = await markInvoicePaid(props.invoice.id, values)
    visible.value = false
    emit('paid', invoice)
  } catch (error) {
    if (applyServerErrors(error)) return
    notify.error(error)
    // Status invoice sudah berubah (mis. baru dibatalkan): tutup dan tampilkan yang terbaru.
    if (error.status === 409) visible.value = false
    emit('failed', error)
  }
})
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="`Tandai lunas ${invoice.number}`"
    :style="{ width: 'min(34rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="mark-paid-form" class="form-stack" novalidate @submit="onSubmit">
      <p>
        Pastikan <strong>{{ formatRupiah(invoice.amount) }}</strong> dari
        <strong>{{ invoice.schoolName }}</strong> sudah masuk ke rekening.
      </p>
      <Message severity="warn" :closable="false" data-testid="paid-effect">
        {{ effect }} Invoice yang sudah lunas tidak dapat dikembalikan menjadi belum dibayar.
      </Message>
      <FormDateTimePicker name="paidAt" label="Tanggal bayar" :timezone="zone" required />
      <dl class="detail-list">
        <dt>Penyedia</dt>
        <dd>Manual (transfer bank)</dd>
      </dl>
      <FormInputText
        name="providerRef"
        label="Nomor bukti transfer"
        placeholder="TRF-20261203-001"
        hint="Opsional, tetapi harus unik bila diisi."
      />
      <FormTextarea name="notes" label="Catatan" placeholder="Transfer BRI a.n. bendahara" />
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
          form="mark-paid-form"
          label="Tandai lunas"
          icon="pi pi-check"
          data-testid="mark-paid-submit"
          :loading="form.isSubmitting.value"
          :disabled="form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
