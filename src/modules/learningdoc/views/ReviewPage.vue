<script setup>
import { computed, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useQueryState } from '@/shared/composables/useQueryState'
import { formatDateTime } from '@/shared/utils/format'
import { SchoolContextBar, useSchoolContext } from '@/modules/academic'
import { useAuthStore } from '@/modules/auth'
import { useAdminAccess } from '@/modules/administration'
import { SemesterSwitcher, useWorkingSemester } from '@/modules/teaching'
import { listSubmissions } from '../api/learningdoc.api'
import DocStatusTag from '../components/DocStatusTag.vue'
import ReviewDialog from '../components/ReviewDialog.vue'
import { useLoader } from '@/shared/composables/useLoader'
import { APPROVED, MENU_REVIEW, PENDING, REVISION, SUBMITTED } from '../constants'
import { isOwn, statusView, targetLabel } from '../utils/obligations'

const ALL = 'all'
const STATUSES = [SUBMITTED, REVISION, APPROVED, PENDING]

// Verifikasi hanya oleh pengguna sekolah; pengguna platform hanya melihat.
const auth = useAuthStore()
const { can, canWrite } = useAdminAccess(MENU_REVIEW, { schoolOnly: true })
const { query, update } = useQueryState({
  school_id: { type: 'string' },
  semester: { type: 'string' },
  status: { type: 'string', options: [...STATUSES, ALL], default: SUBMITTED },
  teacher_id: { type: 'string' },
  subject_id: { type: 'string' },
  doc_type_id: { type: 'string' },
  // Pengumpulan yang sedang dibuka.
  doc: { type: 'string' },
})
const school = useSchoolContext({ query, update })
const semester = useWorkingSemester({ query, update, school })

// Seluruh antrean satu semester (tanpa halaman di backend): disaring di sini, dan pilihan filter
// diambil dari isinya sehingga peninjau tidak perlu hak lihat guru, mapel, atau jenis perangkat.
const { data, loading, error, load, clear } = useLoader(() =>
  listSubmissions({
    schoolId: school.scopeId.value,
    semesterId: semester.id.value,
    statuses: STATUSES,
  }),
)
watch(
  [semester.ready, semester.id, school.scopeId],
  ([ready]) => {
    if (ready) load()
    else clear()
  },
  { immediate: true },
)

const all = computed(() => data.value ?? [])
const FILTERS = [
  { key: 'teacher_id', of: (s) => s.teacher, placeholder: 'Semua guru' },
  { key: 'subject_id', of: (s) => s.subject, placeholder: 'Semua mapel' },
  { key: 'doc_type_id', of: (s) => s.docType, placeholder: 'Semua jenis' },
]
const filters = computed(() =>
  FILTERS.map((f) => ({
    ...f,
    options: [...new Map(all.value.map((s) => [f.of(s).id, f.of(s).name]))]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id')),
  })),
)
const matching = computed(() =>
  all.value.filter((s) =>
    FILTERS.every((f) => !query.value[f.key] || f.of(s).id === query.value[f.key]),
  ),
)
const statusOptions = computed(() => [
  ...STATUSES.map((value) => ({
    value,
    // `pending` di antrean selalu sudah pernah mengunggah.
    label: `${value === PENDING ? 'Draf guru' : statusView({ status: value }).label} (${
      matching.value.filter((s) => s.status === value).length
    })`,
  })),
  { value: ALL, label: `Semua status (${matching.value.length})` },
])
const items = computed(() =>
  query.value.status === ALL
    ? matching.value
    : matching.value.filter((s) => s.status === query.value.status),
)

const own = (row) => isOwn(row, auth.user?.id)
const actionLabel = (row) =>
  row.status === SUBMITTED && can.value.update && !own(row) ? 'Periksa' : 'Lihat'

const dialogVisible = computed({
  get: () => Boolean(query.value.doc),
  set: (open) => !open && update({ doc: '' }),
})
</script>

<template>
  <div class="page">
    <PageHeader
      title="Verifikasi Perangkat"
      description="Periksa perangkat pembelajaran yang diajukan guru"
    />
    <SchoolContextBar :context="school" />

    <template v-if="school.ready.value">
      <SemesterSwitcher :semester="semester" :inactive-locked="false" />
      <EmptyState
        v-if="!semester.calendar.loading.value && !semester.id.value"
        icon="pi pi-calendar"
        title="Belum ada semester aktif"
        description="Aktifkan atau pilih semester terlebih dahulu."
      />
      <EmptyState
        v-else-if="error && !data"
        icon="pi pi-exclamation-circle"
        title="Antrean tidak dapat dimuat"
        :description="error.message"
      >
        <Button label="Coba lagi" icon="pi pi-refresh" @click="load()" />
      </EmptyState>
      <Card v-else>
        <template #content>
          <div class="form-stack">
            <div class="toolbar">
              <Select
                class="toolbar__filter--wide"
                :model-value="query.status"
                :options="statusOptions"
                option-label="label"
                option-value="value"
                aria-label="Filter status"
                @update:model-value="(value) => update({ status: value })"
              />
              <Select
                v-for="f in filters"
                :key="f.key"
                class="toolbar__filter"
                :model-value="query[f.key] || null"
                :options="f.options"
                option-label="label"
                option-value="value"
                :placeholder="f.placeholder"
                :aria-label="f.placeholder"
                filter
                show-clear
                @update:model-value="(value) => update({ [f.key]: value ?? '' })"
              />
            </div>
            <DataTable
              :value="items"
              :loading="loading"
              data-key="id"
              :rows="50"
              :paginator="items.length > 50"
              striped-rows
              scrollable
            >
              <template #empty>
                <EmptyState
                  icon="pi pi-check-circle"
                  :title="
                    query.status === SUBMITTED
                      ? 'Tidak ada perangkat yang menunggu verifikasi'
                      : 'Tidak ada perangkat yang ditampilkan'
                  "
                />
              </template>
              <Column header="Guru" field="teacher.name" sortable>
                <template #body="{ data: row }">
                  {{ row.teacher.name }}
                  <Tag v-if="own(row)" value="Perangkat Anda" severity="info" />
                </template>
              </Column>
              <Column header="Perangkat" field="docType.name" sortable>
                <template #body="{ data: row }">
                  {{ row.docType.name }}
                  <div class="text-muted">{{ targetLabel(row) }}</div>
                </template>
              </Column>
              <Column header="Diajukan" field="submittedAt" sortable>
                <template #body="{ data: row }">
                  {{ row.submittedAt ? formatDateTime(row.submittedAt) : '-' }}
                  <div class="text-muted">
                    {{ row.version ? `Versi ${row.version} · ` : '' }}{{ row.fileCount }} berkas
                  </div>
                </template>
              </Column>
              <Column header="Status">
                <template #body="{ data: row }">
                  <DocStatusTag :status="row.status" :file-count="row.fileCount" />
                </template>
              </Column>
              <Column>
                <template #header><span class="visually-hidden">Aksi</span></template>
                <template #body="{ data: row }">
                  <Button
                    :label="actionLabel(row)"
                    size="small"
                    severity="secondary"
                    outlined
                    :aria-label="`${actionLabel(row)} ${row.docType.name} ${row.teacher.name} ${targetLabel(row)}`"
                    @click="update({ doc: row.id })"
                  />
                </template>
              </Column>
            </DataTable>
          </div>
        </template>
      </Card>
    </template>

    <ReviewDialog
      v-model:visible="dialogVisible"
      :submission-id="query.doc || null"
      :school-id="school.scopeId.value"
      :can-review="can.update"
      :can-write="canWrite"
      @changed="load({ keep: true })"
    />
  </div>
</template>
