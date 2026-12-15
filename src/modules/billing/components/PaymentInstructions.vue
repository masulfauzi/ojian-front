<script setup>
import { onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import { useClipboard } from '@/shared/composables/useClipboard'
import { formatRupiah } from '@/shared/utils/format'
import { getPaymentInstructions } from '../api/billing.api'

/** Cara pembayaran invoice belum lunas. Seluruh isi rekening dan kontak berasal dari backend. */
defineProps({
  invoice: { type: Object, required: true },
})

const { copy } = useClipboard()
const info = ref(null)
const error = ref(null)
const loading = ref(false)

async function load() {
  loading.value = true
  error.value = null
  try {
    info.value = await getPaymentInstructions()
  } catch (err) {
    error.value = err
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <Card data-testid="payment-instructions">
    <template #title>Cara pembayaran</template>
    <template #content>
      <div class="form-stack">
        <Message v-if="error" severity="warn" :closable="false" data-testid="payment-error">
          <div class="app-banner__body">
            <span>{{ error.message }}</span>
            <Button label="Coba lagi" size="small" outlined :loading="loading" @click="load" />
          </div>
        </Message>
        <p v-else-if="!info" class="text-muted">Memuat instruksi pembayaran…</p>
        <template v-else>
          <p>
            Transfer <strong>{{ formatRupiah(invoice.amount) }}</strong> ke rekening berikut, lalu
            kirim bukti transfer dan nomor invoice <strong>{{ invoice.number }}</strong> ke kontak
            konfirmasi.
          </p>
          <dl class="detail-list">
            <dt>Bank</dt>
            <dd data-testid="payment-bank">{{ info.bankName }}</dd>
            <dt>Nomor rekening</dt>
            <dd>
              <span class="copy-value">
                <span data-testid="payment-account">{{ info.accountNumber }}</span>
                <Button
                  icon="pi pi-copy"
                  text
                  rounded
                  size="small"
                  aria-label="Salin nomor rekening"
                  data-testid="payment-copy"
                  @click="copy(info.accountNumber, 'Nomor rekening')"
                />
              </span>
            </dd>
            <dt>Atas nama</dt>
            <dd data-testid="payment-holder">{{ info.accountHolder }}</dd>
            <dt>Kontak konfirmasi</dt>
            <dd data-testid="payment-contact">{{ info.confirmationContact }}</dd>
            <template v-if="info.confirmationEmail">
              <dt>Email konfirmasi</dt>
              <dd data-testid="payment-email">
                <a :href="`mailto:${info.confirmationEmail}`">{{ info.confirmationEmail }}</a>
              </dd>
            </template>
          </dl>
          <p v-if="info.notes" class="payment-notes" data-testid="payment-notes">
            {{ info.notes }}
          </p>
        </template>
      </div>
    </template>
  </Card>
</template>
