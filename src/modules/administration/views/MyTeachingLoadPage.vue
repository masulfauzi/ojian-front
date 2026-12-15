<script setup>
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import ProgressSpinner from 'primevue/progressspinner'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useQueryState } from '@/shared/composables/useQueryState'
import { formatNumber } from '@/shared/utils/format'
import { useSchoolContext } from '@/modules/academic'
import { SemesterSwitcher, useWorkingSemester } from '@/modules/teaching'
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
const loading = ref(false)
const loadError = ref(null)
let seq = 0
async function fetchLoad() {
  const current = ++seq
  load.value = null
  if (!semester.ready.value) return
  loading.value = true
  loadError.value = null
  try {
    const result = await getMyWorkload({ semesterId: semester.id.value })
    if (current === seq) load.value = result
  } catch (error) {
    if (current === seq) loadError.value = error
  } finally {
    if (current === seq) loading.value = false
  }
}
watch(() => [semester.ready.value, semester.id.value], fetchLoad, { immediate: true })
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
      </div>
      <div class="grid-2">
        <Card>
          <template #title>Tugas mengajar</template>
          <template #content>
            <p v-if="!load.assignments.length" class="text-muted">
              Belum ada tugas mengajar di semester ini.
            </p>
            <ul v-else class="assign-teachers">
              <li v-for="item in load.assignments" :key="item.id">
                <div>
                  <strong>{{ item.subject.name }}</strong> · {{ item.class.name }}
                  <div class="text-muted">{{ roleLabel(item.role) }}</div>
                  <div v-if="item.notes" class="text-muted">{{ item.notes }}</div>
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
