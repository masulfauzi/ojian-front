<script setup>
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Select from 'primevue/select'
import EmptyState from '@/shared/components/EmptyState.vue'
import { DEFAULT_PAGE_SIZE } from '@/shared/composables/usePagedList'
import { formatDate, formatRupiah } from '@/shared/utils/format'
import { useInvoiceDownload } from '../composables/useInvoiceDownload'
import { INVOICE_KINDS, INVOICE_STATUSES, INVOICE_UNPAID, invoiceKindLabel } from '../constants'
import { ownDate } from '../utils/subscription'
import InvoiceStatusTag from './InvoiceStatusTag.vue'

/** Daftar invoice dengan filter status/jenis dan halaman; filter disimpan pemanggil (query URL). */
defineProps({
  invoices: { type: Array, required: true },
  total: { type: Number, default: 0 },
  loading: { type: Boolean, default: false },
  /** { page, status, kind } */
  query: { type: Object, required: true },
  linkQuery: { type: Object, default: () => ({}) },
  /** Nama route detail; konsol platform memakai halamannya sendiri. */
  detailRoute: { type: String, default: 'invoice-detail' },
  showSchool: { type: Boolean, default: false },
})
const emit = defineEmits(['update'])

const { download, downloadingId } = useInvoiceDownload()
</script>

<template>
  <div class="form-stack" data-testid="invoice-list">
    <div class="toolbar">
      <slot name="filters" />
      <Select
        class="toolbar__filter"
        :model-value="query.status || null"
        :options="INVOICE_STATUSES"
        option-label="label"
        option-value="value"
        placeholder="Semua status"
        aria-label="Filter status invoice"
        show-clear
        data-testid="invoice-filter-status"
        @update:model-value="(value) => emit('update', { status: value ?? '', page: 1 })"
      />
      <Select
        class="toolbar__filter toolbar__filter--wide"
        :model-value="query.kind || null"
        :options="INVOICE_KINDS"
        option-label="label"
        option-value="value"
        placeholder="Semua jenis"
        aria-label="Filter jenis invoice"
        show-clear
        data-testid="invoice-filter-kind"
        @update:model-value="(value) => emit('update', { kind: value ?? '', page: 1 })"
      />
    </div>
    <DataTable
      :value="invoices"
      :loading="loading"
      :total-records="total"
      :rows="DEFAULT_PAGE_SIZE"
      :first="(query.page - 1) * DEFAULT_PAGE_SIZE"
      data-key="id"
      lazy
      paginator
      paginator-template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport"
      current-page-report-template="{first}–{last} dari {totalRecords} invoice"
      striped-rows
      @page="(event) => emit('update', { page: event.page + 1 })"
    >
      <template #empty>
        <EmptyState
          icon="pi pi-receipt"
          title="Belum ada invoice"
          description="Invoice terbit saat sekolah berlangganan atau mengajukan event ujian."
        />
      </template>
      <Column header="Invoice">
        <template #body="{ data }">
          <RouterLink
            :to="{ name: detailRoute, params: { id: data.id }, query: linkQuery }"
            class="link-strong"
            >{{ data.number }}</RouterLink
          >
          <div class="text-muted">{{ invoiceKindLabel(data.kind) }}</div>
        </template>
      </Column>
      <Column v-if="showSchool" header="Sekolah">
        <template #body="{ data }">{{ data.schoolName }}</template>
      </Column>
      <Column header="Rincian">
        <template #body="{ data }">
          {{ data.items[0]?.description ?? '-' }}
          <div v-if="data.items.length > 1" class="text-muted">
            dan {{ data.items.length - 1 }} baris lain
          </div>
        </template>
      </Column>
      <Column header="Jumlah">
        <template #body="{ data }">{{ formatRupiah(data.amount) }}</template>
      </Column>
      <Column header="Status">
        <template #body="{ data }"><InvoiceStatusTag :invoice="data" /></template>
      </Column>
      <Column header="Terbit">
        <template #body="{ data }">
          {{ formatDate(ownDate(data.issuedAt), { dateStyle: 'medium' }) }}
          <div v-if="data.status === INVOICE_UNPAID" class="text-muted">
            Jatuh tempo {{ formatDate(ownDate(data.dueAt), { dateStyle: 'medium' }) }}
          </div>
        </template>
      </Column>
      <Column>
        <template #header><span class="visually-hidden">Aksi</span></template>
        <template #body="{ data }">
          <Button
            icon="pi pi-download"
            severity="secondary"
            text
            rounded
            :aria-label="`Unduh PDF ${data.number}`"
            :loading="downloadingId === data.id"
            @click="download(data)"
          />
        </template>
      </Column>
    </DataTable>
  </div>
</template>
