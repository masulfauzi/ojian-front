<script setup>
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import ProgressSpinner from 'primevue/progressspinner'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useQueryState } from '@/shared/composables/useQueryState'
import { formatDate, formatNumber } from '@/shared/utils/format'
import { useSchoolContext } from '@/modules/academic'
import { SemesterSwitcher, useWorkingSemester } from '@/modules/teaching'
import { getMyRealization } from '../api/assignment.api'
import { getMyWorkload } from '../api/workload.api'
import LoadStatusTag from '../components/LoadStatusTag.vue'
import { roleLabel } from '../constants'

// Hanya untuk guru sekolah (backend menolak pengguna platform).
const { query, update } = useQueryState({
  school_id: { type: 'string' },
  semester: { type: 'string' },
})
const school = useSchoolContext({ query, update })
const semester = useWorkingSemester({ query, update, school })

const load = ref(null)
// Realisasi pelengkap: gagal dimuat tidak menutup daftar tugas.
const realization = ref(null)
const realizationError = ref(null)
const loading = ref(false)
const loadError = ref(null)
let seq = 0
async function fetchLoad() {
  const current = ++seq
  load.value = null
  realization.value = null
  realizationError.value = null
  if (!semester.ready.value) return
  loading.value = true
  loadError.value = null
  try {
    const scope = { semesterId: semester.id.value }
    const [result, progress] = await Promise.all([
      getMyWorkload(scope),
      getMyRealization(scope).catch((error) => ({ error })),
    ])
    if (current !== seq) return
    load.value = result
    if (progress.error) realizationError.value = progress.error
    else realization.value = progress
  } catch (error) {
    if (current === seq) loadError.value = error
  } finally {
    if (current === seq) loading.value = false
  }
}
watch(() => [semester.ready.value, semester.id.value], fetchLoad, { immediate: true })

const progressOf = (assignment) => realization.value?.byAssignment[assignment.id] ?? null
/** Selisih jadwal mengajar; null bila JP jadwal sama dengan JP tugas. */
function scheduleNote({ scheduleStatus, scheduledHours }, { hoursPerWeek }) {
  if (scheduleStatus === 'unscheduled') return 'Belum ada di jadwal mengajar'
  return scheduleStatus === 'under' || scheduleStatus === 'over'
    ? `Di jadwal ${scheduledHours} JP, tugas ${hoursPerWeek} JP per minggu`
    : null
}
</script>

<template>
  <div class="page">
    <PageHeader
      title="Tugas Mengajar Saya"
      description="Kelas, mapel, dan tugas tambahan Anda pada semester ini"
    />
    <SemesterSwitcher :semester="semester" :inactive-locked="false" />

    <div v-if="loading || semester.calendar.loading.value" class="center-block">
      <ProgressSpinner style="width: 3rem" />
    </div>
    <EmptyState
      v-else-if="loadError"
      icon="pi pi-exclamation-circle"
      title="Tugas mengajar tidak dapat dimuat"
      :description="loadError.message"
    >
      <Button label="Coba lagi" icon="pi pi-refresh" @click="fetchLoad" />
    </EmptyState>
    <EmptyState
      v-else-if="!load"
      icon="pi pi-calendar"
      title="Belum ada semester aktif"
      description="Hubungi admin sekolah untuk mengaktifkan semester."
    />
    <template v-else>
      <div class="stat-grid">
        <div class="stat-card">
          <span class="stat-card__label">JP mengajar</span>
          <span class="stat-card__value" data-testid="my-teaching">{{ load.teachingHours }}</span>
        </div>
        <div class="stat-card">
          <span class="stat-card__label">JP tugas tambahan</span>
          <span class="stat-card__value" data-testid="my-duty">{{
            formatNumber(load.dutyHours)
          }}</span>
        </div>
        <div class="stat-card">
          <span class="stat-card__label">Total JP per minggu</span>
          <span class="stat-card__value" data-testid="my-total">{{
            formatNumber(load.totalHours)
          }}</span>
          <div><LoadStatusTag :status="load.status" /></div>
          <span class="text-muted"
            >Ambang sekolah {{ load.thresholds.min }}–{{ load.thresholds.max }} JP</span
          >
        </div>
        <div v-if="realization" class="stat-card" data-testid="my-realization">
          <span class="stat-card__label">Terlaksana di jurnal</span>
          <span class="stat-card__value">{{ formatNumber(realization.percent) }}%</span>
          <span class="text-muted"
            >{{ realization.realizedHours }} dari {{ formatNumber(realization.plannedHours) }} JP
            rencana sampai {{ formatDate(realization.until) }} ({{
              formatNumber(realization.effectiveWeeks)
            }}
            minggu efektif)</span
          >
        </div>
      </div>
      <Message v-if="realizationError" severity="warn" :closable="false">
        Realisasi JP tidak dapat dimuat: {{ realizationError.message }}
      </Message>
      <Message
        v-if="realization?.unassignedJournals.length"
        severity="warn"
        :closable="false"
        data-testid="my-unassigned"
      >
        Jurnal di luar tugas mengajar, tidak dihitung sebagai realisasi:
        {{
          realization.unassignedJournals
            .map((j) => `${j.subject.name} ${j.class.name} (${j.realizedHours} JP)`)
            .join(', ')
        }}.
      </Message>
      <div class="grid-2">
        <Card>
          <template #title>Tugas mengajar</template>
          <template #content>
            <p v-if="!load.assignments.length" class="text-muted">
              Belum ada tugas mengajar di semester ini.
            </p>
            <ul v-else class="assign-teachers">
              <li v-for="item in load.assignments" :key="item.id">
                <div class="assign-teachers__main">
                  <strong>{{ item.subject.name }}</strong> · {{ item.class.name }}
                  <div class="text-muted">{{ roleLabel(item.role) }}</div>
                  <div v-if="item.notes" class="text-muted">{{ item.notes }}</div>
                  <template v-if="progressOf(item)">
                    <ProgressBar
                      :value="Math.min(100, progressOf(item).percent)"
                      :show-value="false"
                      class="assign-teachers__progress"
                      :aria-label="`Realisasi ${item.subject.name} ${item.class.name}`"
                    />
                    <div class="text-muted" :data-testid="`realization-${item.id}`">
                      Terlaksana {{ progressOf(item).realizedHours }} dari
                      {{ formatNumber(progressOf(item).plannedHours) }} JP ({{
                        formatNumber(progressOf(item).percent)
                      }}%), {{ progressOf(item).meetings }} pertemuan
                    </div>
                    <div v-if="scheduleNote(progressOf(item), item)" class="text-muted">
                      <i class="pi pi-calendar" aria-hidden="true" />
                      {{ scheduleNote(progressOf(item), item) }}
                    </div>
                  </template>
                </div>
                <span class="assign-teachers__hours">{{ item.hoursPerWeek }} JP</span>
              </li>
            </ul>
          </template>
        </Card>
        <Card>
          <template #title>Tugas tambahan</template>
          <template #content>
            <p v-if="!load.duties.length" class="text-muted">Tidak ada tugas tambahan.</p>
            <ul v-else class="assign-teachers">
              <li v-for="item in load.duties" :key="item.id">
                <div>
                  <strong>{{ item.name }}</strong>
                  <div v-if="item.notes" class="text-muted">{{ item.notes }}</div>
                </div>
                <span class="assign-teachers__hours"
                  >{{ formatNumber(item.equivalentHours) }} JP</span
                >
              </li>
            </ul>
          </template>
        </Card>
      </div>
    </template>
  </div>
</template>
