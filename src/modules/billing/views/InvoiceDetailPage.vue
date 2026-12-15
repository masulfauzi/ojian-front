<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import ProgressSpinner from 'primevue/progressspinner'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { usePageVisible } from '@/shared/composables/usePageVisible'
import { useCan } from '@/modules/auth'
import { getInvoice } from '../api/billing.api'
import InvoiceDetails from '../components/InvoiceDetails.vue'
import PaymentInstructions from '../components/PaymentInstructions.vue'
import { useInvoiceDownload } from '../composables/useInvoiceDownload'
import { INVOICE_UNPAID, invoiceKindLabel } from '../constants'
import { useProductStore } from '../stores/product.store'

const route = useRoute()
const router = useRouter()
const canEvents = useCan('exam_events')
const products = useProductStore()
const { download, downloadingId } = useInvoiceDownload()

const invoice = ref(null)
const loadError = ref(null)
let seq = 0

// Konteks sekolah pengguna platform ikut dibawa saat kembali atau membuka event.
const linkQuery = computed(() =>
  route.query.school_id ? { school_id: route.query.school_id } : {},
)
const isEventInvoice = computed(() => invoice.value?.kind.startsWith('exam_event'))

async function load(id) {
  const current = ++seq
  invoice.value = null
  loadError.value = null
  try {
    const result = await getInvoice(id)
    if (current === seq) invoice.value = result
  } catch (error) {
    if (current === seq) loadError.value = error
  }
}

watch(
  () => route.params.id,
  (id) => id && load(id),
  { immediate: true },
)

// Pembayaran dikonfirmasi di luar aplikasi ini: periksa lagi saat pengguna kembali ke tab.
usePageVisible(async () => {
  const current = invoice.value
  if (current?.status !== INVOICE_UNPAID) return
  const latest = await getInvoice(current.id).catch(() => null)
  if (!latest || invoice.value?.id !== current.id) return
  invoice.value = latest
  if (latest.status !== INVOICE_UNPAID) products.refresh()
})
</script>

<template>
  <div class="page">
    <PageHeader
      :title="invoice?.number ?? 'Invoice'"
      :description="invoice ? invoiceKindLabel(invoice.kind) : ''"
    >
      <template #actions>
        <Button
          label="Langganan & Tagihan"
          icon="pi pi-arrow-left"
          severity="secondary"
          outlined
          @click="router.push({ name: 'billing', query: linkQuery })"
        />
        <Button
          v-if="invoice && isEventInvoice && canEvents.view"
          label="Buka event"
          icon="pi pi-calendar"
          severity="secondary"
          outlined
          data-testid="invoice-event"
          @click="
            router.push({
              name: 'exam-event-detail',
              params: { id: invoice.refId },
              query: linkQuery,
            })
          "
        />
        <Button
          v-if="invoice"
          label="Unduh PDF"
          icon="pi pi-download"
          data-testid="invoice-pdf"
          :loading="downloadingId === invoice.id"
          @click="download(invoice)"
        />
      </template>
    </PageHeader>

    <EmptyState
      v-if="loadError"
      icon="pi pi-exclamation-circle"
      title="Invoice tidak dapat dimuat"
      :description="loadError.message"
    />
    <div v-else-if="!invoice" class="center-block">
      <ProgressSpinner style="width: 3rem" />
    </div>

    <InvoiceDetails v-else :invoice="invoice">
      <PaymentInstructions v-if="invoice.status === INVOICE_UNPAID" :invoice="invoice" />
    </InvoiceDetails>
  </div>
</template>
