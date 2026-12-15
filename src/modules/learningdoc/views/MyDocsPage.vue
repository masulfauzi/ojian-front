<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import ProgressSpinner from 'primevue/progressspinner'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useQueryState } from '@/shared/composables/useQueryState'
import { formatDate, formatNumber } from '@/shared/utils/format'
import { useSchoolContext } from '@/modules/academic'
import { useAdminAccess } from '@/modules/administration'
import { SemesterSwitcher, useWorkingSemester } from '@/modules/teaching'
import { getMyObligations } from '../api/learningdoc.api'
import DocStatusTag from '../components/DocStatusTag.vue'
import ObligationDialog from '../components/ObligationDialog.vue'
import { useLoader } from '@/shared/composables/useLoader'
import { APPROVED, MENU_MINE, REVISION, SUBMITTED } from '../constants'
import { groupObligations, isEditable } from '../utils/obligations'

const FILTERS = [
  { value: 'todo', label: 'Perlu dikerjakan', test: (o) => isEditable(o.status) },
  { value: 'overdue', label: 'Lewat batas', test: (o) => o.overdue },
  { value: SUBMITTED, label: 'Menunggu verifikasi', test: (o) => o.status === SUBMITTED },
  { value: APPROVED, label: 'Diterima', test: (o) => o.status === APPROVED },
]

// Hanya untuk guru sekolah (backend menolak pengguna platform).
const { can, canWrite } = useAdminAccess(MENU_MINE, { schoolOnly: true })
const { query, update } = useQueryState({
  school_id: { type: 'string' },
  semester: { type: 'string' },
  show: { type: 'string', options: FILTERS.map((f) => f.value) },
})
const school = useSchoolContext({ query, update })
const semester = useWorkingSemester({ query, update, school })

const { data, loading, error, load, clear } = useLoader(() =>
  getMyObligations({ semesterId: semester.id.value }),
)
watch(
  [semester.ready, semester.id],
  ([ready]) => {
    if (ready) load()
    else clear()
  },
  { immediate: true },
)

const items = computed(() => data.value?.items ?? [])
const filters = computed(() =>
  FILTERS.map((f) => ({ ...f, label: `${f.label} (${items.value.filter(f.test).length})` })),
)
const groups = computed(() => {
  const filter = FILTERS.find((f) => f.value === query.value.show)
  return groupObligations(filter ? items.value.filter(filter.test) : items.value)
})

const selectedKey = ref(null)
const dialogVisible = ref(false)
const selected = computed(() => items.value.find((o) => o.key === selectedKey.value) ?? null)
function open(item) {
  selectedKey.value = item.key
  dialogVisible.value = true
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="Perangkat Saya"
      description="Perangkat pembelajaran yang perlu dikumpulkan sesuai tugas mengajar Anda"
    />
    <SemesterSwitcher :semester="semester" :inactive-locked="false" />

    <div v-if="(loading && !data) || semester.calendar.loading.value" class="center-block">
      <ProgressSpinner style="width: 3rem" />
    </div>
    <EmptyState
      v-else-if="error && !data"
      icon="pi pi-exclamation-circle"
      title="Perangkat tidak dapat dimuat"
      :description="error.message"
    >
      <Button label="Coba lagi" icon="pi pi-refresh" @click="load()" />
    </EmptyState>
    <EmptyState
      v-else-if="!data"
      icon="pi pi-calendar"
      title="Belum ada semester aktif"
      description="Hubungi admin sekolah untuk mengaktifkan semester."
    />
    <EmptyState
      v-else-if="!items.length"
      icon="pi pi-folder-open"
      title="Belum ada perangkat yang diminta"
      description="Daftar ini terisi setelah sekolah mengatur jenis perangkat dan tugas mengajar Anda semester ini."
    />
    <template v-else>
      <div class="stat-grid">
        <div class="stat-card">
          <span class="stat-card__label">Wajib diterima</span>
          <span class="stat-card__value" data-testid="my-approved"
            >{{ data.summary.approved }}/{{ data.summary.required }}</span
          >
          <span class="text-muted"
            >{{ formatNumber(data.summary.completionPercent) }}% lengkap</span
          >
        </div>
        <div class="stat-card">
          <span class="stat-card__label">Perlu revisi</span>
          <span class="stat-card__value">{{ data.summary.revision }}</span>
        </div>
        <div class="stat-card" :class="{ 'stat-card--danger': data.summary.overdue }">
          <span class="stat-card__label">Lewat batas</span>
          <span class="stat-card__value" data-testid="my-overdue">{{ data.summary.overdue }}</span>
        </div>
      </div>
      <div class="toolbar">
        <Select
          class="toolbar__filter--wide"
          :model-value="query.show || null"
          :options="filters"
          option-label="label"
          option-value="value"
          :placeholder="`Semua (${items.length})`"
          aria-label="Tampilkan"
          show-clear
          @update:model-value="(value) => update({ show: value ?? '' })"
        />
      </div>
      <EmptyState
        v-if="!groups.length"
        icon="pi pi-check-circle"
        title="Tidak ada perangkat di pilihan ini"
      />
      <section v-for="group in groups" :key="group.key" class="doc-group">
        <h2 class="doc-group__title">
          {{ group.subject.name }} · Tingkat {{ group.gradeLevel }}
          <span class="text-muted">({{ group.classes.join(', ') }})</span>
        </h2>
        <ul class="doc-list">
          <li v-for="item in group.items" :key="item.key">
            <button
              type="button"
              class="doc-item"
              :data-testid="`obligation-${item.key}`"
              @click="open(item)"
            >
              <strong>{{ item.docType.name }}</strong>
              <span v-if="item.class" class="text-muted">Kelas {{ item.class.name }}</span>
              <span class="tag-list">
                <DocStatusTag :status="item.status" :file-count="item.fileCount" />
                <Tag
                  v-if="item.overdue"
                  value="Lewat batas"
                  icon="pi pi-exclamation-triangle"
                  severity="danger"
                />
                <Tag v-if="!item.required" value="Opsional" severity="secondary" />
              </span>
              <span class="text-muted">
                {{ item.dueDate ? `Batas ${formatDate(item.dueDate)}` : 'Tanpa batas waktu' }}
                <template v-if="item.fileCount"> · {{ item.fileCount }} berkas</template>
              </span>
              <span v-if="item.status === REVISION && item.reviewNote" class="doc-item__note"
                >Catatan: {{ item.reviewNote }}</span
              >
            </button>
          </li>
        </ul>
      </section>
    </template>

    <ObligationDialog
      v-model:visible="dialogVisible"
      :obligation="selected"
      :semester-id="semester.id.value"
      :can="can"
      :can-write="canWrite"
      @changed="load({ keep: true })"
    />
  </div>
</template>
