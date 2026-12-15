<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import DatePicker from 'primevue/datepicker'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import ProgressBar from 'primevue/progressbar'
import Tag from 'primevue/tag'
import EmptyState from '@/shared/components/EmptyState.vue'
import { fromISODate, toISODate } from '@/shared/utils/date'
import { formatDate, formatNumber } from '@/shared/utils/format'
import { getRealization } from '../api/assignment.api'
import { roleLabel, SCHEDULE_STATUSES } from '../constants'

/** Rencana dan realisasi JP semua guru, jadwal yang tidak cocok, dan jurnal tanpa tugas. */
const props = defineProps({
  ready: { type: Boolean, default: false },
  /** { schoolId, semesterId } */
  scope: { type: Object, required: true },
  semester: { type: Object, default: null },
  /** 'YYYY-MM-DD'; kosong = hari ini */
  until: { type: String, default: '' },
})
const emit = defineEmits(['update:until'])

// Tanggal dari semester lain (mis. setelah ganti semester) diabaikan.
const untilDate = computed(() => {
  const { startDate, endDate } = props.semester ?? {}
  const inside = (!startDate || props.until >= startDate) && (!endDate || props.until <= endDate)
  return inside ? props.until : ''
})

const report = ref(null)
const loading = ref(false)
const error = ref(null)
let seq = 0
async function load() {
  const current = ++seq
  if (!props.ready) return
  loading.value = true
  error.value = null
  try {
    const result = await getRealization({ ...props.scope, until: untilDate.value })
    if (current === seq) report.value = result
  } catch (cause) {
    if (current === seq) error.value = cause
  } finally {
    if (current === seq) loading.value = false
  }
}
watch(
  [() => props.ready, () => props.scope.schoolId, () => props.scope.semesterId, untilDate],
  ([, school, semester], [, oldSchool, oldSemester]) => {
    // Semester lain: angka lama tidak boleh tetap terlihat.
    if (school !== oldSchool || semester !== oldSemester) report.value = null
    load()
  },
  { immediate: true },
)

const search = ref('')
const matching = (rows = []) => {
  const text = search.value.trim().toLowerCase()
  return rows
    .filter(({ teacher, subject, class: classroom }) =>
      `${teacher.name} ${subject.name} ${classroom.name}`.toLowerCase().includes(text),
    )
    .map((row) => ({ ...row, key: `${row.teacher.id}:${row.class.id}:${row.subject.id}` }))
}
const items = computed(() => matching(report.value?.items))
const mismatches = computed(() => matching(report.value?.mismatches))
const unassigned = computed(() => matching(report.value?.unassignedJournals))
const scheduleOf = (status) => SCHEDULE_STATUSES.find((s) => s.value === status)
</script>

<template>
  <EmptyState
    v-if="error"
    icon="pi pi-exclamation-circle"
    title="Realisasi tidak dapat dimuat"
    :description="error.message"
  >
    <Button label="Coba lagi" icon="pi pi-refresh" @click="load" />
  </EmptyState>
  <div v-else class="form-stack">
    <div class="toolbar">
      <IconField class="toolbar__search">
        <InputIcon class="pi pi-search" />
        <InputText
          v-model="search"
          placeholder="Cari guru, mapel, atau kelas"
          aria-label="Cari realisasi"
          fluid
        />
      </IconField>
      <DatePicker
        class="toolbar__filter"
        :model-value="fromISODate(untilDate || report?.until)"
        :min-date="fromISODate(semester?.startDate) ?? undefined"
        :max-date="fromISODate(semester?.endDate) ?? undefined"
        date-format="dd/mm/yy"
        aria-label="Sampai tanggal"
        show-icon
        icon-display="input"
        :manual-input="false"
        @update:model-value="(date) => emit('update:until', toISODate(date) ?? '')"
      />
    </div>
    <template v-if="report">
      <p class="text-muted" data-testid="realization-basis">
        Sampai {{ formatDate(report.until) }}, {{ formatNumber(report.effectiveWeeks) }} minggu
        efektif. Rencana = JP per minggu × minggu efektif; terlaksana = JP di jurnal.
      </p>
      <div class="stat-grid">
        <div class="stat-card">
          <span class="stat-card__label">JP rencana</span>
          <span class="stat-card__value">{{ formatNumber(report.plannedHours) }}</span>
        </div>
        <div class="stat-card">
          <span class="stat-card__label">JP terlaksana</span>
          <span class="stat-card__value">{{ formatNumber(report.realizedHours) }}</span>
        </div>
        <div class="stat-card">
          <span class="stat-card__label">Realisasi</span>
          <span class="stat-card__value" data-testid="realization-percent"
            >{{ formatNumber(report.percent) }}%</span
          >
        </div>
        <div class="stat-card">
          <span class="stat-card__label">Jadwal tidak cocok</span>
          <span class="stat-card__value">{{ report.mismatches.length }}</span>
        </div>
      </div>
    </template>

    <DataTable
      :value="items"
      :loading="loading"
      data-key="id"
      :rows="50"
      :paginator="items.length > 50"
      striped-rows
      scrollable
      data-testid="realization-items"
    >
      <template #empty>
        <EmptyState icon="pi pi-chart-bar" title="Tidak ada tugas mengajar yang ditampilkan" />
      </template>
      <Column header="Guru" field="teacher.name" sortable>
        <template #body="{ data }">
          {{ data.teacher.name }}
          <div class="text-muted">{{ roleLabel(data.role) }}</div>
        </template>
      </Column>
      <Column header="Mapel & kelas" field="subject.name" sortable>
        <template #body="{ data }">
          {{ data.subject.name }}
          <div class="text-muted">{{ data.class.name }}</div>
        </template>
      </Column>
      <Column header="JP/minggu" field="hoursPerWeek" sortable />
      <Column header="Rencana" field="plannedHours" sortable>
        <template #body="{ data }">{{ formatNumber(data.plannedHours) }} JP</template>
      </Column>
      <Column header="Terlaksana" field="realizedHours" sortable>
        <template #body="{ data }">
          {{ data.realizedHours }} JP
          <div class="text-muted">{{ data.meetings }} pertemuan</div>
        </template>
      </Column>
      <Column header="Realisasi" field="percent" sortable>
        <template #body="{ data }">
          {{ formatNumber(data.percent) }}%
          <ProgressBar
            :value="Math.min(100, data.percent)"
            :show-value="false"
            class="assign-teachers__progress"
            :aria-label="`Realisasi ${data.teacher.name} ${data.subject.name} ${data.class.name}`"
          />
        </template>
      </Column>
    </DataTable>

    <section v-if="mismatches.length" class="form-stack" data-testid="realization-mismatches">
      <h2 class="form-section-title">Jadwal mengajar tidak cocok dengan tugas</h2>
      <DataTable
        :value="mismatches"
        data-key="key"
        :rows="25"
        :paginator="mismatches.length > 25"
        size="small"
        scrollable
      >
        <Column header="Guru" field="teacher.name" />
        <Column header="Mapel" field="subject.name" />
        <Column header="Kelas" field="class.name" />
        <Column header="Tugas">
          <template #body="{ data }">{{ data.assignedHours }} JP/minggu</template>
        </Column>
        <Column header="Jadwal">
          <template #body="{ data }">{{ data.scheduledHours }} JP/minggu</template>
        </Column>
        <Column header="Status">
          <template #body="{ data }">
            <Tag
              :value="scheduleOf(data.status)?.label ?? data.status"
              :icon="scheduleOf(data.status)?.icon"
              :severity="scheduleOf(data.status)?.severity"
            />
          </template>
        </Column>
      </DataTable>
    </section>

    <section v-if="unassigned.length" class="form-stack" data-testid="realization-unassigned">
      <h2 class="form-section-title">Jurnal tanpa tugas mengajar</h2>
      <p class="text-muted">Tidak dihitung sebagai realisasi.</p>
      <DataTable
        :value="unassigned"
        data-key="key"
        :rows="25"
        :paginator="unassigned.length > 25"
        size="small"
        scrollable
      >
        <Column header="Guru" field="teacher.name" />
        <Column header="Mapel" field="subject.name" />
        <Column header="Kelas" field="class.name" />
        <Column header="JP jurnal">
          <template #body="{ data }"
            >{{ data.realizedHours }} JP ({{ data.meetings }} pertemuan)</template
          >
        </Column>
      </DataTable>
    </section>
  </div>
</template>
