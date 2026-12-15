<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import Select from 'primevue/select'
import EmptyState from '@/shared/components/EmptyState.vue'
import NoteDialog from '@/shared/components/NoteDialog.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { DEFAULT_PAGE_SIZE, usePagedList } from '@/shared/composables/usePagedList'
import { useQueryState } from '@/shared/composables/useQueryState'
import { formatDate } from '@/shared/utils/format'
import { useCan } from '@/modules/auth'
import { lastValidDate, ownDate, productLabel } from '@/modules/billing'
import { SchoolSelect } from '@/modules/school'
import { cancelEntitlement, listPlatformEntitlements } from '../api/finance.api'
import EntitlementStatusTag from '../components/EntitlementStatusTag.vue'
import GrantDialog from '../components/GrantDialog.vue'
import {
  ENTITLEMENT_STATUSES,
  MENU_ENTITLEMENTS,
  PAID_PRODUCTS,
  canCancelEntitlement,
  sourceLabel,
} from '../constants'

const can = useCan(MENU_ENTITLEMENTS)
const notify = useNotify()
const { query, update, isActiveRoute } = useQueryState({
  page: { type: 'page' },
  school_id: { type: 'string' },
  product: { type: 'string', options: PAID_PRODUCTS.map((p) => p.value) },
  status: { type: 'string', options: ENTITLEMENT_STATUSES.map((s) => s.value) },
})

const list = usePagedList(listPlatformEntitlements)
async function load() {
  const { school_id: schoolId, ...rest } = query.value
  try {
    await list.fetch({ ...rest, schoolId, limit: DEFAULT_PAGE_SIZE })
  } catch (error) {
    notify.error(error)
  }
}
watch(query, () => isActiveRoute() && load(), { immediate: true })

const grantVisible = ref(false)
function onGranted(item) {
  notify.success(`Langganan ${productLabel(item.product)} diberikan ke ${item.schoolName}`)
  load()
}

const cancelling = ref(null)
const cancelVisible = ref(false)
function openCancel(item) {
  cancelling.value = item
  cancelVisible.value = true
}
const cancelEffect = computed(() => {
  const item = cancelling.value
  if (item.status === 'pending')
    return 'Pengajuan langganan dibatalkan dan invoice yang belum dibayar ikut dibatalkan.'
  if (item.product === 'exam') return 'Jatah event ujian gratis sekolah ini hilang.'
  const name = productLabel(item.product)
  const paid = item.source === 'payment' ? ' Invoice yang sudah lunas tidak berubah.' : ''
  return `Data ${name} menjadi hanya bisa dilihat, kecuali sekolah punya langganan ${name} lain yang masih berlaku.${paid}`
})
async function submitCancel(reason) {
  const item = await cancelEntitlement(cancelling.value.id, reason)
  notify.success(`Langganan ${productLabel(item.product)} ${item.schoolName} dicabut`)
  load()
}

const day = (value) => formatDate(value, { dateStyle: 'medium' })
</script>

<template>
  <div class="page">
    <PageHeader
      title="Langganan Sekolah"
      description="Langganan berbayar, uji coba, dan pemberian manual"
    >
      <template v-if="can.create" #actions>
        <Button
          label="Beri langganan"
          icon="pi pi-gift"
          data-testid="grant-open"
          @click="grantVisible = true"
        />
      </template>
    </PageHeader>

    <Card>
      <template #content>
        <div class="form-stack">
          <div class="toolbar">
            <div class="toolbar__filter toolbar__filter--wide">
              <SchoolSelect
                :model-value="query.school_id || null"
                placeholder="Semua sekolah"
                @update:model-value="(id) => update({ school_id: id ?? '', page: 1 })"
              />
            </div>
            <Select
              class="toolbar__filter"
              :model-value="query.product || null"
              :options="PAID_PRODUCTS"
              option-label="label"
              option-value="value"
              placeholder="Semua produk"
              aria-label="Filter produk"
              show-clear
              @update:model-value="(value) => update({ product: value ?? '', page: 1 })"
            />
            <Select
              class="toolbar__filter"
              :model-value="query.status || null"
              :options="ENTITLEMENT_STATUSES"
              option-label="label"
              option-value="value"
              placeholder="Semua status"
              aria-label="Filter status"
              show-clear
              @update:model-value="(value) => update({ status: value ?? '', page: 1 })"
            />
          </div>
          <DataTable
            :value="list.items.value"
            :loading="list.loading.value"
            :total-records="list.meta.value.total"
            :rows="DEFAULT_PAGE_SIZE"
            :first="(query.page - 1) * DEFAULT_PAGE_SIZE"
            data-key="id"
            lazy
            paginator
            paginator-template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink CurrentPageReport"
            current-page-report-template="{first}–{last} dari {totalRecords} langganan"
            striped-rows
            scrollable
            data-testid="entitlements"
            @page="(event) => update({ page: event.page + 1 })"
          >
            <template #empty>
              <EmptyState icon="pi pi-key" title="Tidak ada langganan yang cocok" />
            </template>
            <Column field="schoolName" header="Sekolah" />
            <Column header="Produk">
              <template #body="{ data }">
                {{ productLabel(data.product) }}
                <div class="text-muted">{{ sourceLabel(data.source) }}</div>
              </template>
            </Column>
            <Column header="Masa berlaku">
              <template #body="{ data }">
                {{ day(ownDate(data.validFrom)) }} –
                {{ data.validUntil ? day(lastValidDate(data.validUntil)) : 'sampai dipakai' }}
                <div v-if="data.semesterLabel" class="text-muted">{{ data.semesterLabel }}</div>
              </template>
            </Column>
            <Column header="Status">
              <template #body="{ data }"><EntitlementStatusTag :entitlement="data" /></template>
            </Column>
            <Column header="Catatan">
              <template #body="{ data }"
                ><span class="text-muted">{{ data.notes ?? '-' }}</span></template
              >
            </Column>
            <Column v-if="can.update" header="Aksi">
              <template #body="{ data }">
                <Button
                  v-if="canCancelEntitlement(data)"
                  v-tooltip.top="'Cabut'"
                  icon="pi pi-times-circle"
                  severity="danger"
                  text
                  rounded
                  :aria-label="`Cabut ${productLabel(data.product)} ${data.schoolName}`"
                  @click="openCancel(data)"
                />
              </template>
            </Column>
          </DataTable>
        </div>
      </template>
    </Card>

    <GrantDialog
      v-model:visible="grantVisible"
      :initial-school="query.school_id || null"
      @granted="onGranted"
    />
    <NoteDialog
      v-if="cancelling"
      v-model:visible="cancelVisible"
      :header="`Cabut langganan ${productLabel(cancelling.product)}?`"
      :message="cancelling.schoolName"
      label="Alasan"
      field="reason"
      confirm-label="Cabut langganan"
      confirm-icon="pi pi-times-circle"
      danger
      :submit="submitCancel"
    >
      <Message severity="warn" :closable="false" data-testid="cancel-effect">{{
        cancelEffect
      }}</Message>
    </NoteDialog>
  </div>
</template>
