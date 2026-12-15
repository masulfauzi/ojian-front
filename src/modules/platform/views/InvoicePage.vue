<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import EmptyState from '@/shared/components/EmptyState.vue'
import NoteDialog from '@/shared/components/NoteDialog.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useLoader } from '@/shared/composables/useLoader'
import { useNotify } from '@/shared/composables/useNotify'
import { useCan } from '@/modules/auth'
import {
  INVOICE_UNPAID,
  InvoiceDetails,
  getInvoice,
  invoiceKindLabel,
  useInvoiceDownload,
} from '@/modules/billing'
import { voidInvoice } from '../api/finance.api'
import MarkPaidDialog from '../components/MarkPaidDialog.vue'
import { MENU_INVOICES, MENU_SCHOOLS } from '../constants'
import { voidEffect } from '../utils/invoices'

const PROVIDERS = { manual: 'Manual (transfer bank)', trial: 'Jatah uji coba' }

const route = useRoute()
const router = useRouter()
const notify = useNotify()
const can = useCan(MENU_INVOICES)
const canSchools = useCan(MENU_SCHOOLS)
const { download, downloadingId } = useInvoiceDownload()

const { data: invoice, error, load, clear } = useLoader(() => getInvoice(route.params.id))
watch(
  () => route.params.id,
  (id) => (id ? load() : clear()),
  { immediate: true },
)

const payable = computed(() => can.value.update && invoice.value?.status === INVOICE_UNPAID)
const paidVisible = ref(false)
const voidVisible = ref(false)

function onPaid(updated) {
  invoice.value = updated
  notify.success(`${updated.number} ditandai lunas`)
}
async function submitVoid(reason) {
  try {
    invoice.value = await voidInvoice(invoice.value.id, reason)
    notify.success(`${invoice.value.number} dibatalkan`)
  } catch (err) {
    // Status sudah berubah (mis. baru saja dilunasi pengguna lain): tampilkan yang terbaru.
    if (err.status === 409) {
      voidVisible.value = false
      load({ keep: true })
    }
    throw err
  }
}
</script>

<template>
  <div class="page">
    <PageHeader
      :title="invoice?.number ?? 'Invoice'"
      :description="invoice ? invoiceKindLabel(invoice.kind) : ''"
    >
      <template #actions>
        <Button
          label="Semua tagihan"
          icon="pi pi-arrow-left"
          severity="secondary"
          outlined
          @click="router.push({ name: 'platform-invoices' })"
        />
        <template v-if="invoice">
          <Button
            v-if="canSchools.view"
            label="Buka sekolah"
            icon="pi pi-building"
            severity="secondary"
            outlined
            @click="router.push({ name: 'platform-school', params: { id: invoice.schoolId } })"
          />
          <Button
            label="Unduh PDF"
            icon="pi pi-download"
            severity="secondary"
            outlined
            data-testid="invoice-pdf"
            :loading="downloadingId === invoice.id"
            @click="download(invoice)"
          />
        </template>
        <template v-if="payable">
          <Button
            label="Batalkan invoice"
            icon="pi pi-ban"
            severity="danger"
            outlined
            data-testid="invoice-void-open"
            @click="voidVisible = true"
          />
          <Button
            label="Tandai lunas"
            icon="pi pi-check"
            data-testid="invoice-paid-open"
            @click="paidVisible = true"
          />
        </template>
      </template>
    </PageHeader>

    <EmptyState
      v-if="error && !invoice"
      icon="pi pi-exclamation-circle"
      title="Invoice tidak dapat dimuat"
      :description="error.message"
    />
    <div v-else-if="!invoice" class="center-block"><ProgressSpinner style="width: 3rem" /></div>
    <template v-else>
      <InvoiceDetails :invoice="invoice">
        <template #summary>
          <template v-if="invoice.provider">
            <dt>Penyedia</dt>
            <dd data-testid="invoice-provider">
              {{ PROVIDERS[invoice.provider] ?? invoice.provider }}
            </dd>
          </template>
          <template v-if="invoice.notes">
            <dt>Catatan</dt>
            <dd class="pre-line">{{ invoice.notes }}</dd>
          </template>
        </template>
      </InvoiceDetails>

      <MarkPaidDialog
        v-model:visible="paidVisible"
        :invoice="invoice"
        @paid="onPaid"
        @failed="load({ keep: true })"
      />
      <NoteDialog
        v-model:visible="voidVisible"
        :header="`Batalkan ${invoice.number}?`"
        label="Alasan"
        field="reason"
        placeholder="Mis. salah hitung peserta"
        confirm-label="Batalkan invoice"
        confirm-icon="pi pi-ban"
        danger
        :submit="submitVoid"
      >
        <Message severity="warn" :closable="false" data-testid="void-effect">
          {{ voidEffect(invoice) }} Pembatalan tidak dapat diurungkan, dan alasannya terlihat oleh
          sekolah.
        </Message>
      </NoteDialog>
    </template>
  </div>
</template>
