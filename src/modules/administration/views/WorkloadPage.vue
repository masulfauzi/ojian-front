<script setup>
import { computed, ref, watch } from 'vue'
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
import { useQueryState } from '@/shared/composables/useQueryState'
import { downloadBlob } from '@/shared/utils/download'
import { formatNumber } from '@/shared/utils/format'
import {
  SchoolContextBar,
  semesterLabel as formatSemester,
  useSchoolContext,
} from '@/modules/academic'
import { SemesterSwitcher, useWorkingSemester } from '@/modules/teaching'
import { exportWorkload, getSettings, getWorkload, updateSettings } from '../api/workload.api'
import LoadStatusTag from '../components/LoadStatusTag.vue'
import SettingsDialog from '../components/SettingsDialog.vue'
import { useAdminAccess } from '../composables/useAdminAccess'
import { LOAD_STATUSES, MENU_WORKLOAD } from '../constants'

const { can, canWrite } = useAdminAccess(MENU_WORKLOAD)
const notify = useNotify()

const { query, update } = useQueryState({
  school_id: { type: 'string' },
  semester: { type: 'string' },
  status: { type: 'string', options: LOAD_STATUSES.map((s) => s.value) },
})
const school = useSchoolContext({ query, update })
const semester = useWorkingSemester({ query, update, school })
const scope = () => ({ schoolId: school.scopeId.value, semesterId: semester.id.value })

const recap = ref(null)
const loading = ref(false)
const loadError = ref(null)
let seq = 0
async function load() {
  const current = ++seq
  if (!semester.ready.value) {
    recap.value = null
    return
  }
  loading.value = true
  loadError.value = null
  try {
    const result = await getWorkload(scope())
    if (current === seq) recap.value = result
  } catch (error) {
    if (current === seq) loadError.value = error
  } finally {
    if (current === seq) loading.value = false
  }
}
watch(() => [semester.ready.value, semester.id.value, school.scopeId.value], load, {
  immediate: true,
})

const search = ref('')
const items = computed(() => {
  const text = search.value.trim().toLowerCase()
  return (recap.value?.items ?? []).filter(
    ({ teacher, status }) =>
      (!query.value.status || status === query.value.status) &&
      (!text || `${teacher.name} ${teacher.username}`.toLowerCase().includes(text)),
  )
})

const exporting = ref(false)
async function runExport() {
  exporting.value = true
  try {
    const s = semester.current.value
    const { blob, filename } = await exportWorkload({
      ...scope(),
      semesterLabel: s ? formatSemester(s.yearName, s.termName) : '',
    })
    downloadBlob(blob, filename)
    notify.success(`Berkas ${filename} diunduh`)
  } catch (error) {
    notify.error(error)
  } finally {
    exporting.value = false
  }
}

const settingsVisible = ref(false)
async function saveSettings(values) {
  await updateSettings(values, scope())
  notify.success('Pengaturan disimpan')
  await load()
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="Rekap Beban Mengajar"
      description="JP mengajar ditambah tugas tambahan setiap guru"
    >
      <template v-if="school.ready.value" #actions>
        <Button
          v-if="can.update"
          label="Pengaturan"
          icon="pi pi-cog"
          severity="secondary"
          outlined
          :disabled="!canWrite"
          data-testid="workload-settings"
          @click="settingsVisible = true"
        />
        <Button
          label="Unduh Excel"
          icon="pi pi-download"
          :loading="exporting"
          :disabled="!recap || exporting"
          data-testid="workload-export"
          @click="runExport"
        />
      </template>
    </PageHeader>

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
        v-else-if="loadError"
        icon="pi pi-exclamation-circle"
        title="Rekap tidak dapat dimuat"
        :description="loadError.message"
      >
        <Button label="Coba lagi" icon="pi pi-refresh" @click="load" />
      </EmptyState>
      <template v-else>
        <div v-if="recap" class="stat-grid">
          <div class="stat-card">
            <span class="stat-card__label">Guru</span>
            <span class="stat-card__value">{{ recap.summary.teachers }}</span>
          </div>
          <div v-for="s in LOAD_STATUSES" :key="s.value" class="stat-card">
            <span class="stat-card__label"
              ><i :class="s.icon" aria-hidden="true" /> {{ s.label }}</span
            >
            <span class="stat-card__value" :data-testid="`load-${s.value}`">{{
              recap.summary[s.value]
            }}</span>
          </div>
        </div>
        <Card>
          <template #content>
            <div class="form-stack">
              <div class="toolbar">
                <IconField class="toolbar__search">
                  <InputIcon class="pi pi-search" />
                  <InputText
                    v-model="search"
                    placeholder="Cari nama atau NIP"
                    aria-label="Cari guru"
                    fluid
                  />
                </IconField>
                <Select
                  class="toolbar__filter"
                  :model-value="query.status || null"
                  :options="LOAD_STATUSES"
                  option-label="label"
                  option-value="value"
                  placeholder="Semua status"
                  aria-label="Filter status"
                  show-clear
                  @update:model-value="(value) => update({ status: value ?? '' })"
                />
                <span v-if="recap" class="text-muted" data-testid="thresholds">
                  Ambang {{ recap.thresholds.min }}–{{ recap.thresholds.max }} JP per minggu
                </span>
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
                  <EmptyState icon="pi pi-users" title="Tidak ada guru yang ditampilkan" />
                </template>
                <Column header="Guru" field="teacher.name" sortable>
                  <template #body="{ data }">
                    {{ data.teacher.name }}
                    <div class="text-muted">{{ data.teacher.username }}</div>
                  </template>
                </Column>
                <Column header="JP mengajar" field="teachingHours" sortable>
                  <template #body="{ data }">
                    {{ data.teachingHours }}
                    <div class="text-muted">{{ data.classes }} kelas</div>
                  </template>
                </Column>
                <Column header="JP tugas tambahan" field="dutyHours" sortable>
                  <template #body="{ data }">{{ formatNumber(data.dutyHours) }}</template>
                </Column>
                <Column header="Total JP" field="totalHours" sortable>
                  <template #body="{ data }"
                    ><strong>{{ formatNumber(data.totalHours) }}</strong></template
                  >
                </Column>
                <Column header="Status">
                  <template #body="{ data }"><LoadStatusTag :status="data.status" /></template>
                </Column>
              </DataTable>
            </div>
          </template>
        </Card>
      </template>
    </template>

    <SettingsDialog
      v-model:visible="settingsVisible"
      :can-write="canWrite"
      :load="() => getSettings(scope())"
      :submit="saveSettings"
    />
  </div>
</template>
