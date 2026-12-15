<script setup>
import { watch } from 'vue'
import Card from 'primevue/card'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import DateFilter from '@/shared/components/DateFilter.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { DEFAULT_PAGE_SIZE, usePagedList } from '@/shared/composables/usePagedList'
import { useQueryState, useSearchInput } from '@/shared/composables/useQueryState'
import { InvoiceList } from '@/modules/billing'
import { SchoolSelect } from '@/modules/school'
import { listPlatformInvoices } from '../api/finance.api'

const notify = useNotify()
const { query, update, isActiveRoute } = useQueryState({
  page: { type: 'page' },
  search: { type: 'string' },
  school_id: { type: 'string' },
  status: { type: 'string', options: ['unpaid', 'paid', 'void'] },
  kind: { type: 'string', options: ['subscription', 'exam_event', 'exam_event_addon'] },
  from: { type: 'string' },
  to: { type: 'string' },
})
const searchInput = useSearchInput(
  () => query.value.search,
  (search) => update({ search, page: 1 }),
)

const list = usePagedList(listPlatformInvoices)
async function load() {
  const { school_id: schoolId, ...rest } = query.value
  try {
    await list.fetch({ ...rest, schoolId, limit: DEFAULT_PAGE_SIZE })
  } catch (error) {
    notify.error(error)
  }
}
watch(query, () => isActiveRoute() && load(), { immediate: true })
</script>

<template>
  <div class="page">
    <PageHeader
      title="Tagihan Sekolah"
      description="Invoice semua sekolah. Buka invoice untuk menandai lunas atau membatalkan."
    />
    <Card>
      <template #content>
        <InvoiceList
          :invoices="list.items.value"
          :total="list.meta.value.total"
          :loading="list.loading.value"
          :query="query"
          detail-route="platform-invoice"
          show-school
          @update="update"
        >
          <template #filters>
            <IconField class="toolbar__search">
              <InputIcon class="pi pi-search" />
              <InputText
                v-model="searchInput"
                placeholder="Cari nomor invoice atau sekolah"
                aria-label="Cari invoice"
                fluid
              />
            </IconField>
            <div class="toolbar__filter toolbar__filter--wide">
              <SchoolSelect
                :model-value="query.school_id || null"
                placeholder="Semua sekolah"
                @update:model-value="(id) => update({ school_id: id ?? '', page: 1 })"
              />
            </div>
            <DateFilter
              :model-value="query.from"
              label="Terbit sejak"
              :max="query.to"
              @update:model-value="(from) => update({ from, page: 1 })"
            />
            <DateFilter
              :model-value="query.to"
              label="Terbit sampai"
              :min="query.from"
              @update:model-value="(to) => update({ to, page: 1 })"
            />
          </template>
        </InvoiceList>
      </template>
    </Card>
  </div>
</template>
