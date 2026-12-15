<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import EmptyState from '@/shared/components/EmptyState.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { formatDate, formatNumber } from '@/shared/utils/format'
import { BILLING_PATH, listEventInvoices } from '@/modules/billing'
import { STATUS_AWAITING_PAYMENT } from '../constants'
import { formatRupiah } from '../utils/bill'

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

const STATUS = {
  unpaid: { label: 'Belum dibayar', severity: 'warn' },
  paid: { label: 'Lunas', severity: 'success' },
  void: { label: 'Dibatalkan', severity: 'secondary' },
}
const KIND = { exam_event: 'Peserta awal', exam_event_addon: 'Peserta tambahan' }

// Halaman Langganan & Tagihan menyusul (F2): tautan hanya tampil bila route-nya sudah ada.
const hasBillingPage = computed(() => router.getRoutes().some((r) => r.path === BILLING_PATH))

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
    <div v-if="hasBillingPage" class="toolbar">
      <Button
        label="Buka Langganan & Tagihan"
        icon="pi pi-wallet"
        severity="secondary"
        outlined
        @click="router.push(BILLING_PATH)"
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
          {{ data.number }}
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
          <Tag
            :value="STATUS[data.status]?.label ?? data.status"
            :severity="STATUS[data.status]?.severity"
          />
          <div v-if="data.voidReason" class="text-muted">{{ data.voidReason }}</div>
        </template>
      </Column>
      <Column header="Jatuh tempo">
        <template #body="{ data }">{{
          data.status === 'unpaid' ? formatDate(data.dueAt) : '-'
        }}</template>
      </Column>
    </DataTable>
  </div>
</template>
