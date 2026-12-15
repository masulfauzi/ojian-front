<script setup>
import { computed } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import FormTextarea from '@/shared/components/form/FormTextarea.vue'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useLoader } from '@/shared/composables/useLoader'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { formatZoned } from '@/shared/utils/zonedTime'
import { useCan } from '@/modules/auth'
import { getPaymentSettings, updatePaymentSettings } from '../api/finance.api'
import { MENU_PAYMENT } from '../constants'
import { paymentSettingsSchema } from '../schemas/platform.schema'
import { placeholderFields } from '../utils/payment'

const can = useCan(MENU_PAYMENT)
const notify = useNotify()
const { ask } = useConfirm()
const readonly = computed(() => !can.value.update)

const form = useForm({ validationSchema: toTypedSchema(paymentSettingsSchema) })
const applyServerErrors = useServerErrors(form)

function reset(settings) {
  const { updatedAt: _, ...values } = settings
  form.resetForm({
    values: {
      ...values,
      confirmationEmail: values.confirmationEmail ?? '',
      notes: values.notes ?? '',
    },
  })
}
const {
  data: settings,
  error,
  load,
} = useLoader(async () => {
  const result = await getPaymentSettings()
  reset(result)
  return result
})
load()

// Menurut data tersimpan, bukan isian: peringatan baru hilang setelah disimpan.
const placeholders = computed(() => (settings.value ? placeholderFields(settings.value) : []))

const onSubmit = form.handleSubmit(async (values) => {
  const ok = await ask({
    header: 'Simpan instruksi pembayaran?',
    message: `Sekolah akan diminta mentransfer ke ${values.bankName} ${values.accountNumber} a.n. ${values.accountHolder}. Periksa sekali lagi nomornya.`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Simpan',
  })
  if (!ok) return
  try {
    settings.value = await updatePaymentSettings(values)
    reset(settings.value)
    notify.success('Instruksi pembayaran disimpan')
  } catch (err) {
    if (!applyServerErrors(err)) notify.error(err)
  }
})
</script>

<template>
  <div class="page">
    <PageHeader
      title="Pengaturan Pembayaran"
      description="Rekening dan kontak yang dilihat sekolah di halaman tagihan dan PDF invoice"
    >
      <template v-if="settings && !readonly" #actions>
        <Button
          type="submit"
          form="payment-settings"
          label="Simpan"
          icon="pi pi-check"
          data-testid="payment-save"
          :loading="form.isSubmitting.value"
          :disabled="!form.meta.value.dirty || form.isSubmitting.value"
        />
      </template>
    </PageHeader>

    <EmptyState
      v-if="error"
      icon="pi pi-exclamation-circle"
      title="Pengaturan tidak dapat dimuat"
      :description="error.message"
    >
      <Button label="Coba lagi" icon="pi pi-refresh" @click="load()" />
    </EmptyState>
    <div v-else-if="!settings" class="center-block"><ProgressSpinner style="width: 3rem" /></div>
    <template v-else>
      <Message
        v-if="placeholders.length"
        severity="error"
        icon="pi pi-exclamation-triangle"
        :closable="false"
        data-testid="payment-placeholder"
      >
        <strong>Instruksi pembayaran masih berisi nilai contoh.</strong> Sekolah melihat rekening
        yang tidak nyata dan tidak bisa membayar. Yang perlu diisi: {{ placeholders.join(', ') }}.
      </Message>
      <Card>
        <template #content>
          <form id="payment-settings" class="form-stack" novalidate @submit="onSubmit">
            <div class="form-grid">
              <FormInputText
                name="bankName"
                label="Nama bank"
                autocomplete="off"
                :disabled="readonly"
                required
              />
              <FormInputText
                name="accountNumber"
                label="Nomor rekening"
                autocomplete="off"
                :disabled="readonly"
                required
              />
              <FormInputText
                name="accountHolder"
                label="Atas nama"
                autocomplete="off"
                :disabled="readonly"
                required
              />
              <FormInputText
                name="confirmationContact"
                label="Kontak konfirmasi (WhatsApp/telepon)"
                autocomplete="off"
                :disabled="readonly"
                required
              />
              <FormInputText
                name="confirmationEmail"
                label="Email konfirmasi"
                type="email"
                autocomplete="off"
                hint="Opsional."
                :disabled="readonly"
              />
            </div>
            <FormTextarea
              name="notes"
              label="Catatan untuk sekolah"
              placeholder="Cantumkan nomor invoice pada berita transfer."
              :disabled="readonly"
            />
            <p class="text-muted">Terakhir diubah {{ formatZoned(settings.updatedAt) }}</p>
          </form>
        </template>
      </Card>
    </template>
  </div>
</template>
