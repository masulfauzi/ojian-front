<script setup>
import { computed, watch } from 'vue'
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
import { useNotify } from '@/shared/composables/useNotify'
import { DEFAULT_PAGE_SIZE, usePagedList } from '@/shared/composables/usePagedList'
import { useQueryState, useSearchInput } from '@/shared/composables/useQueryState'
import { formatDate, formatNumber } from '@/shared/utils/format'
import { useAuthStore, useCan } from '@/modules/auth'
import {
  SchoolContextBar,
  TERM_GANJIL,
  semesterLabel,
  useAcademicCalendar,
  useSchoolContext,
} from '@/modules/academic'
import { listEvents } from '../api/examevent.api'
import EventStatusTag from '../components/EventStatusTag.vue'
import {
  EVENT_CATEGORIES,
  EVENT_MENU_CODE,
  EVENT_STATUSES,
  STATUS_DRAFT,
  eventCategoryLabel,
} from '../constants'

const router = useRouter()
const auth = useAuthStore()
const can = useCan(EVENT_MENU_CODE)
const notify = useNotify()

const { query, update, isActiveRoute } = useQueryState({
  school_id: { type: 'string' },
  page: { type: 'page' },
  search: { type: 'string' },
  semester: { type: 'string' },
  status: { type: 'string', options: EVENT_STATUSES.map((s) => s.value) },
  category: { type: 'string', options: EVENT_CATEGORIES.map((c) => c.value) },
})
const school = useSchoolContext({ query, update })
const calendar = useAcademicCalendar(school.scopeId, school.ready)
const searchInput = useSearchInput(
  () => query.value.search,
  (search) => update({ search, page: 1 }),
)
// Backend: event hanya dapat dibuat oleh pengguna sekolah.
const canCreate = computed(() => can.value.create && !auth.isPlatformUser)
const semesterOptions = computed(() =>
  calendar.semesters.value.map((s) => ({ value: s.id, label: s.label })),
)

const list = usePagedList((params) => listEvents(params))

async function load() {
  try {
    await list.fetch({
      schoolId: school.scopeId.value,
      page: query.value.page,
      limit: DEFAULT_PAGE_SIZE,
      search: query.value.search,
      semesterId: query.value.semester || undefined,
      status: query.value.status || undefined,
      category: query.value.category || undefined,
    })
  } catch (error) {
    notify.error(error)
  }
}

watch(query, () => isActiveRoute() && school.ready.value && load(), { immediate: true })

const semesterOf = (event) =>
  semesterLabel(event.academicYearName, event.semesterTerm === TERM_GANJIL ? 'Ganjil' : 'Genap')

const open = (event) =>
  router.push({
    name: 'exam-event-detail',
    params: { id: event.id },
    query: school.scopeId.value ? { school_id: school.scopeId.value } : {},
  })
</script>

<template>
  <div class="page">
    <PageHeader
      title="Event Ujian"
      description="Semua jadwal ujian berada di dalam event, maksimal 31 hari per event"
    >
      <template v-if="school.ready.value && canCreate" #actions>
        <Button
          label="Buat event"
          icon="pi pi-plus"
          @click="router.push({ name: 'exam-event-new' })"
        />
      </template>
    </PageHeader>

    <SchoolContextBar :context="school" />

    <Card v-if="school.ready.value">
      <template #content>
        <div class="form-stack">
          <div class="toolbar">
            <IconField class="toolbar__search">
              <InputIcon class="pi pi-search" />
              <InputText
                v-model="searchInput"
                placeholder="Cari nama event"
                aria-label="Cari event"
                fluid
              />
            </IconField>
            <Select
              class="toolbar__filter"
              :model-value="query.status || null"
              :options="EVENT_STATUSES"
              option-label="label"
              option-value="value"
              placeholder="Semua status"
              aria-label="Filter status"
              show-clear
              @update:model-value="(value) => update({ status: value ?? '', page: 1 })"
            />
            <Select
              class="toolbar__filter"
              :model-value="query.semester || null"
              :options="semesterOptions"
              option-label="label"
              option-value="value"
              placeholder="Semua semester"
              aria-label="Filter semester"
              show-clear
              @update:model-value="(value) => update({ semester: value ?? '', page: 1 })"
            />
            <Select
              class="toolbar__filter"
              :model-value="query.category || null"
              :options="EVENT_CATEGORIES"
              option-label="label"
              option-value="value"
              placeholder="Semua jenis ujian"
              aria-label="Filter jenis ujian"
              show-clear
              @update:model-value="(value) => update({ category: value ?? '', page: 1 })"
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
            current-page-report-template="{first}–{last} dari {totalRecords} event"
            striped-rows
            @page="(event) => update({ page: event.page + 1 })"
          >
            <template #empty>
              <EmptyState
                icon="pi pi-calendar"
                title="Belum ada event ujian"
                :description="
                  canCreate
                    ? 'Buat event, pilih kelas sasaran, lalu ajukan agar jadwal ujian bisa dibuat.'
                    : 'Event ujian dibuat oleh admin sekolah.'
                "
              />
            </template>
            <Column header="Event">
              <template #body="{ data }">
                <a href="#" class="link-strong" @click.prevent="open(data)">{{ data.name }}</a>
                <div class="text-muted">{{ eventCategoryLabel(data.category) }}</div>
              </template>
            </Column>
            <Column header="Tanggal">
              <template #body="{ data }">
                {{ formatDate(data.startsOn, { dateStyle: 'medium' }) }} –
                {{ formatDate(data.endsOn, { dateStyle: 'medium' }) }}
                <div class="text-muted">{{ data.days }} hari</div>
              </template>
            </Column>
            <Column header="Semester">
              <template #body="{ data }">{{ semesterOf(data) }}</template>
            </Column>
            <Column header="Status">
              <template #body="{ data }"><EventStatusTag :status="data.status" /></template>
            </Column>
            <Column header="Peserta">
              <template #body="{ data }">{{
                data.status === STATUS_DRAFT ? '-' : formatNumber(data.paidParticipants)
              }}</template>
            </Column>
            <Column>
              <template #header><span class="visually-hidden">Aksi</span></template>
              <template #body="{ data }">
                <Button
                  icon="pi pi-angle-right"
                  severity="secondary"
                  text
                  rounded
                  :aria-label="`Buka ${data.name}`"
                  @click="open(data)"
                />
              </template>
            </Column>
          </DataTable>
        </div>
      </template>
    </Card>
  </div>
</template>
