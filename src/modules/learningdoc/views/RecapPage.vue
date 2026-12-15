<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import ProgressSpinner from 'primevue/progressspinner'
import SelectButton from 'primevue/selectbutton'
import BaseChart from '@/shared/components/BaseChart.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useQueryState } from '@/shared/composables/useQueryState'
import { downloadBlob } from '@/shared/utils/download'
import { formatDate, formatNumber } from '@/shared/utils/format'
import {
  SchoolContextBar,
  semesterLabel as formatSemester,
  useSchoolContext,
} from '@/modules/academic'
import { SemesterSwitcher, useWorkingSemester } from '@/modules/teaching'
import { exportCompleteness, getCompleteness } from '../api/learningdoc.api'
import { useLoader } from '@/shared/composables/useLoader'
import { DOC_STATUSES } from '../constants'

const VIEWS = [
  { value: 'teacher', label: 'Per guru', column: 'Guru' },
  { value: 'subject', label: 'Per mapel', column: 'Mapel' },
  { value: 'type', label: 'Per jenis', column: 'Jenis perangkat' },
]

const notify = useNotify()
const { query, update } = useQueryState({
  school_id: { type: 'string' },
  semester: { type: 'string' },
  by: { type: 'string', options: VIEWS.map((v) => v.value), default: 'teacher' },
})
const school = useSchoolContext({ query, update })
const semester = useWorkingSemester({ query, update, school })
const scope = () => ({ schoolId: school.scopeId.value, semesterId: semester.id.value })

const { data: recap, loading, error, load, clear } = useLoader(() => getCompleteness(scope()))
watch(
  [semester.ready, semester.id, school.scopeId],
  ([ready]) => {
    if (ready) load()
    else clear()
  },
  { immediate: true },
)

const view = computed(() => VIEWS.find((v) => v.value === query.value.by))
const rows = computed(() => recap.value?.[view.value.value] ?? [])

const chartData = computed(() => ({
  labels: rows.value.map((r) => r.name),
  datasets: [...DOC_STATUSES].reverse().map((s) => ({
    label: s.label,
    data: rows.value.map((r) => r[s.value]),
    backgroundColor: s.color,
    stack: 'total',
    maxBarThickness: 28,
  })),
}))
const chartOptions = {
  indexAxis: 'y',
  plugins: { legend: { position: 'bottom' } },
  scales: {
    x: { stacked: true, beginAtZero: true, ticks: { precision: 0 } },
    y: { stacked: true, ticks: { autoSkip: false } },
  },
}
const chartHeight = computed(() => `${Math.max(12, rows.value.length * 2 + 5)}rem`)

const exporting = ref(false)
async function runExport() {
  exporting.value = true
  try {
    const s = semester.current.value
    const { blob, filename } = await exportCompleteness({
      ...scope(),
      semesterLabel: s ? formatSemester(s.yearName, s.termName) : '',
    })
    downloadBlob(blob, filename)
    notify.success(`Berkas ${filename} diunduh`)
  } catch (cause) {
    notify.error(cause)
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="Rekap Kelengkapan"
      description="Kelengkapan perangkat pembelajaran wajib pada semester ini"
    >
      <template v-if="school.ready.value" #actions>
        <Button
          label="Unduh Excel"
          icon="pi pi-download"
          :loading="exporting"
          :disabled="!recap || exporting"
          data-testid="recap-export"
          @click="runExport"
        />
      </template>
    </PageHeader>
    <SchoolContextBar :context="school" />

    <template v-if="school.ready.value">
      <SemesterSwitcher :semester="semester" :inactive-locked="false" />
      <div v-if="loading || semester.calendar.loading.value" class="center-block">
        <ProgressSpinner style="width: 3rem" />
      </div>
      <EmptyState
        v-else-if="error"
        icon="pi pi-exclamation-circle"
        title="Rekap tidak dapat dimuat"
        :description="error.message"
      >
        <Button label="Coba lagi" icon="pi pi-refresh" @click="load()" />
      </EmptyState>
      <EmptyState
        v-else-if="!recap"
        icon="pi pi-calendar"
        title="Belum ada semester aktif"
        description="Aktifkan atau pilih semester terlebih dahulu."
      />
      <EmptyState
        v-else-if="!recap.school.required"
        icon="pi pi-folder-open"
        title="Belum ada perangkat wajib"
        description="Rekap terisi setelah jenis perangkat dan pembagian tugas mengajar semester ini diatur."
      />
      <template v-else>
        <div class="stat-grid">
          <div class="stat-card">
            <span class="stat-card__label">Kelengkapan sekolah</span>
            <span class="stat-card__value" data-testid="recap-percent"
              >{{ formatNumber(recap.school.completionPercent) }}%</span
            >
            <span class="text-muted"
              >{{ recap.school.approved }} dari {{ recap.school.required }} diterima</span
            >
          </div>
          <div class="stat-card">
            <span class="stat-card__label">Sudah dikumpulkan</span>
            <span class="stat-card__value">{{ formatNumber(recap.school.progressPercent) }}%</span>
            <span class="text-muted">diterima atau menunggu verifikasi</span>
          </div>
          <div class="stat-card" :class="{ 'stat-card--danger': recap.school.overdue }">
            <span class="stat-card__label">Lewat batas</span>
            <span class="stat-card__value" data-testid="recap-overdue">{{
              recap.school.overdue
            }}</span>
            <span class="text-muted">per {{ formatDate(recap.today) }}</span>
          </div>
        </div>
        <Card>
          <template #content>
            <div class="form-stack">
              <div class="toolbar">
                <SelectButton
                  :model-value="view.value"
                  :options="VIEWS"
                  option-label="label"
                  option-value="value"
                  :allow-empty="false"
                  aria-label="Rekap"
                  @update:model-value="(value) => update({ by: value })"
                />
              </div>
              <!-- Angka yang sama ada di tabel di bawah. -->
              <div aria-hidden="true">
                <BaseChart
                  :key="view.value"
                  type="bar"
                  :data="chartData"
                  :options="chartOptions"
                  :height="chartHeight"
                />
              </div>
              <DataTable
                :key="view.value"
                :value="rows"
                data-key="id"
                :rows="50"
                :paginator="rows.length > 50"
                striped-rows
                scrollable
                data-testid="recap-table"
              >
                <Column :header="view.column" field="name" sortable>
                  <template #body="{ data }">
                    {{ data.name }}
                    <div class="text-muted">
                      {{ data.extra
                      }}<template v-if="data.dueDate">
                        · batas {{ formatDate(data.dueDate) }}</template
                      >
                    </div>
                  </template>
                </Column>
                <Column header="Wajib" field="required" sortable />
                <Column
                  v-for="s in DOC_STATUSES"
                  :key="s.value"
                  :header="s.label"
                  :field="s.value"
                  sortable
                />
                <Column header="Lewat batas" field="overdue" sortable>
                  <template #body="{ data }">
                    <strong v-if="data.overdue" class="text-danger">{{ data.overdue }}</strong>
                    <template v-else>0</template>
                  </template>
                </Column>
                <Column header="Kelengkapan" field="completionPercent" sortable>
                  <template #body="{ data }">{{ formatNumber(data.completionPercent) }}%</template>
                </Column>
              </DataTable>
            </div>
          </template>
        </Card>
      </template>
    </template>
  </div>
</template>
