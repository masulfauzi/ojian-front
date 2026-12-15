<script setup>
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import EmptyState from '@/shared/components/EmptyState.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { formatDate, formatNumber, formatRupiah } from '@/shared/utils/format'
import { InvoiceStatusTag, listEventInvoices, ownDate } from '@/modules/billing'
import { STATUS_AWAITING_PAYMENT } from '../constants'

const props = defineProps({
  event: { type: Object, required: true },
  schoolId: { type: String, default: null },
  /** Berubah setelah invoice tambahan diterbitkan → muat ulang. */
  version: { type: Number, default: 0 },
})

const router = useRouter()
const notify = useNotify()
const invoices = ref([])
const loading = ref(false)

const KIND = { exam_event: 'Peserta awal', exam_event_addon: 'Peserta tambahan' }

const linkQuery = () => (props.schoolId ? { school_id: props.schoolId } : {})

watch(
  () => [props.event.id, props.event.status, props.version],
  async () => {
    loading.value = true
    try {
      invoices.value = await listEventInvoices(props.event.id, { schoolId: props.schoolId })
    } catch (error) {
      notify.error(error)
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="form-stack">
    <Message v-if="event.status === STATUS_AWAITING_PAYMENT" severity="info" :closable="false">
      Event aktif setelah pembayaran dikonfirmasi oleh tim Mulang.id.
    </Message>
    <div class="toolbar">
      <Button
        label="Buka Langganan & Tagihan"
        icon="pi pi-wallet"
        severity="secondary"
        outlined
        @click="router.push({ name: 'billing', query: linkQuery() })"
      />
    </div>
    <DataTable :value="invoices" :loading="loading" data-key="id" size="small" striped-rows>
      <template #empty>
        <EmptyState
          icon="pi pi-receipt"
          title="Belum ada tagihan"
          description="Invoice diterbitkan saat event diajukan."
        />
      </template>
      <Column header="Invoice">
        <template #body="{ data }">
          <RouterLink
            class="link-strong"
            :to="{ name: 'invoice-detail', params: { id: data.id }, query: linkQuery() }"
            >{{ data.number }}</RouterLink
          >
          <div class="text-muted">{{ KIND[data.kind] ?? data.kind }}</div>
        </template>
      </Column>
      <Column header="Peserta">
        <template #body="{ data }"
          >{{ formatNumber(data.quantity) }} × {{ formatRupiah(data.unitPrice) }}</template
        >
      </Column>
      <Column header="Jumlah">
        <template #body="{ data }">{{ formatRupiah(data.amount) }}</template>
      </Column>
      <Column header="Status">
        <template #body="{ data }">
          <InvoiceStatusTag :invoice="data" />
          <div v-if="data.voidReason" class="text-muted">{{ data.voidReason }}</div>
        </template>
      </Column>
      <Column header="Jatuh tempo">
        <template #body="{ data }">{{
          data.status === 'unpaid' ? formatDate(ownDate(data.dueAt)) : '-'
        }}</template>
      </Column>
    </DataTable>
  </div>
</template>
