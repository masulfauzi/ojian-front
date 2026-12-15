<script setup>
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import { formatDate, formatNumber, formatRupiah } from '@/shared/utils/format'
import { INVOICE_UNPAID } from '../constants'
import { ownDate } from '../utils/subscription'
import InvoiceStatusTag from './InvoiceStatusTag.vue'

/**
 * Isi invoice: ringkasan dan rincian. Dipakai halaman sekolah dan konsol platform.
 * Slot `summary`: baris <dt>/<dd> tambahan; slot default: di antara ringkasan dan rincian.
 */
defineProps({
  invoice: { type: Object, required: true },
})

const ITEM_ROWS = 20
</script>

<template>
  <Card>
    <template #content>
      <dl class="detail-list" data-testid="invoice-summary">
        <dt>Status</dt>
        <dd><InvoiceStatusTag :invoice="invoice" /></dd>
        <dt>Sekolah</dt>
        <dd>{{ invoice.schoolName ?? '-' }}</dd>
        <dt>Tanggal terbit</dt>
        <dd>{{ formatDate(ownDate(invoice.issuedAt)) }}</dd>
        <template v-if="invoice.status === INVOICE_UNPAID">
          <dt>Jatuh tempo</dt>
          <dd data-testid="invoice-due">{{ formatDate(ownDate(invoice.dueAt)) }}</dd>
        </template>
        <template v-if="invoice.paidAt">
          <dt>Tanggal bayar</dt>
          <dd data-testid="invoice-paid">{{ formatDate(ownDate(invoice.paidAt)) }}</dd>
        </template>
        <template v-if="invoice.providerRef">
          <dt>Nomor bukti</dt>
          <dd>{{ invoice.providerRef }}</dd>
        </template>
        <template v-if="invoice.voidedAt">
          <dt>Dibatalkan</dt>
          <dd data-testid="invoice-void">
            {{ formatDate(ownDate(invoice.voidedAt)) }}
            <div v-if="invoice.voidReason" class="text-muted">{{ invoice.voidReason }}</div>
          </dd>
        </template>
        <slot name="summary" />
      </dl>
    </template>
  </Card>

  <slot />

  <Card>
    <template #title>Rincian</template>
    <template #content>
      <DataTable
        :value="invoice.items"
        :paginator="invoice.items.length > ITEM_ROWS"
        :rows="ITEM_ROWS"
        size="small"
        data-testid="invoice-items"
      >
        <Column field="description" header="Keterangan" />
        <Column header="Kuantitas">
          <template #body="{ data }">{{ formatNumber(data.quantity) }}</template>
        </Column>
        <Column header="Harga satuan">
          <template #body="{ data }">{{ formatRupiah(data.unitPrice) }}</template>
        </Column>
        <Column header="Jumlah">
          <template #body="{ data }">{{ formatRupiah(data.amount) }}</template>
        </Column>
      </DataTable>
      <p class="invoice-total">
        Total <strong data-testid="invoice-total">{{ formatRupiah(invoice.amount) }}</strong>
      </p>
    </template>
  </Card>
</template>
