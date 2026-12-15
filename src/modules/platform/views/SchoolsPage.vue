<script setup>
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusTag from '@/shared/components/StatusTag.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { DEFAULT_PAGE_SIZE, usePagedList } from '@/shared/composables/usePagedList'
import { useQueryState, useSearchInput } from '@/shared/composables/useQueryState'
import { ACTIVE_STATUS_OPTIONS } from '@/shared/constants/status'
import { formatDateTime, formatNumber, formatRupiah } from '@/shared/utils/format'
import { useCan } from '@/modules/auth'
import { listPlatformSchools } from '../api/console.api'
import ImpersonateDialog from '../components/ImpersonateDialog.vue'
import ProductTags from '../components/ProductTags.vue'
import SchoolStatusDialog from '../components/SchoolStatusDialog.vue'
import { MENU_SCHOOLS, PAID_PRODUCTS, SCHOOL_SORTS, TRIAL_OPTIONS } from '../constants'

const UNPAID_OPTIONS = [
  { value: true, label: 'Punya tagihan' },
  { value: false, label: 'Tanpa tagihan' },
]
const values = (options) => options.map((o) => o.value)

const router = useRouter()
const can = useCan(MENU_SCHOOLS)
const canUsers = useCan('users')
const notify = useNotify()

const { query, update, isActiveRoute } = useQueryState({
  page: { type: 'page' },
  search: { type: 'string' },
  is_active: { type: 'boolean' },
  product: { type: 'string', options: values(PAID_PRODUCTS) },
  trial: { type: 'string', options: values(TRIAL_OPTIONS) },
  has_unpaid: { type: 'boolean' },
  sort: { type: 'string', options: values(SCHOOL_SORTS) },
})
const searchInput = useSearchInput(
  () => query.value.search,
  (search) => update({ search, page: 1 }),
)
const filter = (key, value) => update({ [key]: value ?? null, page: 1 })

const list = usePagedList(listPlatformSchools)
async function load() {
  const q = query.value
  try {
    await list.fetch({
      page: q.page,
      limit: DEFAULT_PAGE_SIZE,
      search: q.search,
      isActive: q.is_active,
      product: q.product,
      trial: q.trial,
      hasUnpaid: q.has_unpaid,
      sort: q.sort,
    })
  } catch (error) {
    notify.error(error)
  }
}
watch(query, () => isActiveRoute() && load(), { immediate: true })

const selected = ref(null)
const statusVisible = ref(false)
const impersonateVisible = ref(false)
function openStatus(school) {
  selected.value = school
  statusVisible.value = true
}
function openImpersonate(school) {
  selected.value = school
  impersonateVisible.value = true
}
function onChanged(school) {
  notify.success(`${school.name} ${school.isActive ? 'diaktifkan' : 'dinonaktifkan'}`)
  list.replaceItem(school)
}
const open = (school) => router.push({ name: 'platform-school', params: { id: school.id } })
</script>

<template>
  <div class="page">
    <PageHeader title="Sekolah" description="Langganan, tagihan, dan pemakaian semua sekolah" />
    <Card>
      <template #content>
        <div class="form-stack">
          <div class="toolbar">
            <IconField class="toolbar__search">
              <InputIcon class="pi pi-search" />
              <InputText
                v-model="searchInput"
                placeholder="Cari nama, kode, NPSN, atau kota"
                aria-label="Cari sekolah"
                fluid
              />
            </IconField>
            <Select
              class="toolbar__filter"
              :model-value="query.is_active"
              :options="ACTIVE_STATUS_OPTIONS"
              option-label="label"
              option-value="value"
              placeholder="Semua status"
              aria-label="Filter status"
              show-clear
              @update:model-value="(value) => filter('is_active', value)"
            />
            <Select
              class="toolbar__filter"
              :model-value="query.product || null"
              :options="PAID_PRODUCTS"
              option-label="label"
              option-value="value"
              placeholder="Produk aktif"
              aria-label="Filter produk aktif"
              show-clear
              @update:model-value="(value) => filter('product', value)"
            />
            <Select
              class="toolbar__filter"
              :model-value="query.trial || null"
              :options="TRIAL_OPTIONS"
              option-label="label"
              option-value="value"
              placeholder="Uji coba"
              aria-label="Filter uji coba"
              show-clear
              @update:model-value="(value) => filter('trial', value)"
            />
            <Select
              class="toolbar__filter"
              :model-value="query.has_unpaid"
              :options="UNPAID_OPTIONS"
              option-label="label"
              option-value="value"
              placeholder="Tagihan"
              aria-label="Filter tagihan belum dibayar"
              show-clear
              @update:model-value="(value) => filter('has_unpaid', value)"
            />
            <Select
              class="toolbar__filter"
              :model-value="query.sort || 'name'"
              :options="SCHOOL_SORTS"
              option-label="label"
              option-value="value"
              aria-label="Urutkan"
              @update:model-value="(value) => filter('sort', value === 'name' ? null : value)"
            >
              <template #value="{ value }">
                Urut: {{ SCHOOL_SORTS.find((s) => s.value === value)?.label }}
              </template>
            </Select>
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
            current-page-report-template="{first}–{last} dari {totalRecords} sekolah"
            striped-rows
            scrollable
            @page="(event) => update({ page: event.page + 1 })"
          >
            <template #empty>
              <EmptyState icon="pi pi-building" title="Tidak ada sekolah yang cocok" />
            </template>
            <Column header="Sekolah">
              <template #body="{ data }">
                <RouterLink
                  :to="{ name: 'platform-school', params: { id: data.id } }"
                  class="link-strong"
                  >{{ data.name }}</RouterLink
                >
                <div class="text-muted">
                  {{ [data.educationLevel, data.city, data.code].filter(Boolean).join(' · ') }}
                </div>
                <StatusTag v-if="!data.isActive" :active="false" />
              </template>
            </Column>
            <Column header="Produk aktif">
              <template #body="{ data }"><ProductTags :products="data.products" /></template>
            </Column>
            <Column header="Pengguna">
              <template #body="{ data }">
                {{ formatNumber(data.students) }} siswa
                <div class="text-muted">{{ formatNumber(data.teachers) }} guru</div>
              </template>
            </Column>
            <Column header="Belum dibayar">
              <template #body="{ data }">
                <template v-if="data.unpaidInvoices">
                  {{ formatRupiah(data.unpaidTotal) }}
                  <div class="text-muted">{{ data.unpaidInvoices }} invoice</div>
                </template>
                <span v-else class="text-muted">-</span>
              </template>
            </Column>
            <Column header="Aktivitas terakhir">
              <template #body="{ data }">
                <span class="text-muted">{{
                  data.lastActivityAt ? formatDateTime(data.lastActivityAt) : 'Belum pernah masuk'
                }}</span>
              </template>
            </Column>
            <Column header="Aksi">
              <template #body="{ data }">
                <div class="row-actions">
                  <Button
                    v-tooltip.top="'Detail'"
                    icon="pi pi-eye"
                    severity="secondary"
                    text
                    rounded
                    :aria-label="`Detail ${data.name}`"
                    @click="open(data)"
                  />
                  <Button
                    v-if="can.update && canUsers.view"
                    v-tooltip.top="'Masuk sebagai admin'"
                    icon="pi pi-sign-in"
                    severity="secondary"
                    text
                    rounded
                    :disabled="!data.isActive"
                    :aria-label="`Masuk sebagai admin ${data.name}`"
                    @click="openImpersonate(data)"
                  />
                  <Button
                    v-if="can.update"
                    v-tooltip.top="data.isActive ? 'Nonaktifkan' : 'Aktifkan'"
                    :icon="data.isActive ? 'pi pi-ban' : 'pi pi-check-circle'"
                    :severity="data.isActive ? 'danger' : 'success'"
                    text
                    rounded
                    :aria-label="`${data.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${data.name}`"
                    @click="openStatus(data)"
                  />
                </div>
              </template>
            </Column>
          </DataTable>
        </div>
      </template>
    </Card>

    <template v-if="selected">
      <SchoolStatusDialog v-model:visible="statusVisible" :school="selected" @changed="onChanged" />
      <ImpersonateDialog v-model:visible="impersonateVisible" :school="selected" />
    </template>
  </div>
</template>
