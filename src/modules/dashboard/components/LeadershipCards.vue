<script setup>
import { computed } from 'vue'
import { monthKey, monthLabel } from '@/shared/utils/date'
import { formatDate, formatNumber } from '@/shared/utils/format'
import { getActiveSemester } from '@/modules/academic'
import { MENU_ASSIGNMENTS, getValidation } from '@/modules/administration'
import { getSummaryToday, summaryTotals } from '@/modules/attendance'
import { ROLE_PRINCIPAL, useAuthStore } from '@/modules/auth'
import { PRODUCT_ADMIN, PRODUCT_LEARNING } from '@/modules/billing'
import {
  MENU_RECAP,
  MENU_REVIEW,
  SUBMITTED,
  getCompleteness,
  isOwn,
  listSubmissions,
  targetLabel,
} from '@/modules/learningdoc'
import { listJournals } from '@/modules/teaching'
import { monthInSemester, shortages } from '../utils/summary'
import DashboardCard from './DashboardCard.vue'

/**
 * Kartu ringkas pimpinan. Angkanya berasal dari endpoint yang sama dengan halaman tujuannya, untuk
 * semester aktif; tautannya menyebut semester itu karena halaman tujuan mengingat pilihan semester
 * terakhir. Komponen ini dibuat ulang setiap kali role berganti (lihat DashboardPage).
 */
const PREVIEW = 3

const auth = useAuthStore()
const isPrincipal = auth.role === ROLE_PRINCIPAL
const shown = computed(() => ({
  attendance: isPrincipal && auth.can('attendance_reports'),
  completeness: isPrincipal && auth.can(MENU_RECAP),
  pairs: isPrincipal && auth.can(MENU_ASSIGNMENTS),
  journals: isPrincipal && auth.can('journal_reports'),
  hours: !isPrincipal && auth.can(MENU_ASSIGNMENTS),
  queue: !isPrincipal && auth.can(MENU_REVIEW),
}))

// Satu permintaan semester aktif untuk semua kartu; yang gagal diulang lewat "Coba lagi".
let pendingSemester = null
function activeSemester() {
  pendingSemester ??= getActiveSemester().catch((error) => {
    pendingSemester = null
    throw error
  })
  return pendingSemester
}
/** Pemuat kartu per semester: null bila belum ada semester aktif. */
const perSemester = (fetcher) => async () => {
  const semester = await activeSemester()
  return semester && { semester, ...(await fetcher(semester)) }
}

async function loadAttendance() {
  const summary = await getSummaryToday()
  return { ...summary, totals: summaryTotals(summary.classes) }
}
const loadCompleteness = perSemester(async ({ id }) => {
  const { school } = await getCompleteness({ semesterId: id })
  return { school }
})
const loadPairs = perSemester(async ({ id }) => shortages(await getValidation({ semesterId: id })))
const loadJournals = perSemester(async (semester) => {
  const month = monthInSemester(semester, monthKey())
  const { items, meta } = await listJournals({ semesterId: semester.id, month, limit: PREVIEW })
  return { month, items, total: meta.total }
})
const loadQueue = perSemester(async ({ id }) => {
  const items = await listSubmissions({ semesterId: id, statuses: [SUBMITTED] })
  return { items, own: items.filter((item) => isOwn(item, auth.user?.id)).length }
})

const page =
  (name, query = {}) =>
  ({ semester }) => ({ name, query: { ...query, ...(semester && { semester: semester.id }) } })
const journalPage = ({ semester, month }) =>
  page('journal-reports', month ? { month } : {})({ semester })

const percent = (part, total) =>
  `${formatNumber((part / total) * 100, { maximumFractionDigits: 1 })}%`
const shortDate = (value) => formatDate(value, { day: 'numeric', month: 'short', year: 'numeric' })
const pairKey = (item) => `${item.class.id}:${item.subject.id}`
</script>

<template>
  <div class="dashboard-cards">
    <DashboardCard
      v-if="shown.attendance"
      title="Kehadiran hari ini"
      icon="pi pi-check-square"
      :product="PRODUCT_LEARNING"
      :load="loadAttendance"
      :to="{ name: 'attendance-reports' }"
      link-label="Buka Rekap Presensi"
      data-testid="card-attendance"
    >
      <template #default="{ data }">
        <p v-if="!data.isSchoolDay" class="text-muted">Hari ini bukan hari sekolah.</p>
        <p v-else-if="!data.totals.total" class="text-muted">Belum ada siswa di kelas.</p>
        <template v-else>
          <p class="dashboard-card__value">
            {{ percent(data.totals.present + data.totals.late, data.totals.total) }}
          </p>
          <p>
            {{ formatNumber(data.totals.present + data.totals.late) }} dari
            {{ formatNumber(data.totals.total) }} siswa hadir, termasuk
            {{ formatNumber(data.totals.late) }} terlambat
          </p>
          <ul class="dashboard-card__list">
            <li>Belum presensi: {{ formatNumber(data.totals.notYet) }}</li>
            <li>Izin / sakit: {{ formatNumber(data.totals.excused + data.totals.sick) }}</li>
            <li>Alpa: {{ formatNumber(data.totals.absent) }}</li>
          </ul>
        </template>
      </template>
    </DashboardCard>

    <DashboardCard
      v-if="shown.completeness"
      title="Kelengkapan perangkat"
      icon="pi pi-folder-open"
      :product="PRODUCT_ADMIN"
      :load="loadCompleteness"
      :to="page('learning-doc-recap')"
      link-label="Buka Rekap Kelengkapan"
      data-testid="card-completeness"
    >
      <template #default="{ data: { school } }">
        <p v-if="!school.required" class="text-muted">Belum ada perangkat wajib semester ini.</p>
        <template v-else>
          <p class="dashboard-card__value">{{ formatNumber(school.completionPercent) }}%</p>
          <p>
            {{ formatNumber(school.approved) }} dari {{ formatNumber(school.required) }} perangkat
            wajib diterima
          </p>
          <ul class="dashboard-card__list">
            <li>Menunggu verifikasi: {{ formatNumber(school.submitted) }}</li>
            <li>Perlu revisi: {{ formatNumber(school.revision) }}</li>
            <li>Lewat batas: {{ formatNumber(school.overdue) }}</li>
          </ul>
        </template>
      </template>
    </DashboardCard>

    <DashboardCard
      v-if="shown.pairs"
      title="Kelas-mapel tanpa guru"
      icon="pi pi-user-plus"
      :product="PRODUCT_ADMIN"
      :load="loadPairs"
      :to="page('teaching-assignments', { view: 'validation' })"
      link-label="Buka Pembagian Tugas Mengajar"
      data-testid="card-pairs"
    >
      <template #default="{ data }">
        <p v-if="!data.pairs" class="text-muted">Struktur kurikulum atau kelas belum diisi.</p>
        <template v-else>
          <p class="dashboard-card__value">{{ formatNumber(data.unassigned) }}</p>
          <p v-if="!data.unassigned">Semua mapel di semua kelas sudah punya guru.</p>
          <p v-else>dari {{ formatNumber(data.pairs) }} pasangan kelas-mapel</p>
          <ul v-if="data.unassigned" class="dashboard-card__list">
            <li v-for="item in data.unassignedItems.slice(0, PREVIEW)" :key="pairKey(item)">
              {{ item.class.name }} · {{ item.subject.name }}
            </li>
            <li v-if="data.unassigned > PREVIEW">
              dan {{ formatNumber(data.unassigned - PREVIEW) }} lainnya
            </li>
          </ul>
        </template>
      </template>
    </DashboardCard>

    <DashboardCard
      v-if="shown.journals"
      title="Jurnal mengajar"
      icon="pi pi-book"
      :product="PRODUCT_LEARNING"
      :load="loadJournals"
      :to="journalPage"
      link-label="Buka Rekap Jurnal"
      data-testid="card-journals"
    >
      <template #default="{ data }">
        <p class="dashboard-card__value">{{ formatNumber(data.total) }}</p>
        <p>jurnal {{ data.month ? `pada ${monthLabel(data.month)}` : 'pada semester ini' }}</p>
        <p v-if="!data.total" class="text-muted">Belum ada guru yang mengisi jurnal.</p>
        <ul v-else class="dashboard-card__list" aria-label="Jurnal terbaru">
          <li v-for="item in data.items" :key="item.id">
            {{ shortDate(item.journalDate) }} · {{ item.teacher?.name }} · {{ item.class?.name }}
            {{ item.subject?.name }}
          </li>
        </ul>
      </template>
    </DashboardCard>

    <DashboardCard
      v-if="shown.hours"
      title="Kekurangan jam mengajar"
      icon="pi pi-clock"
      :product="PRODUCT_ADMIN"
      :load="loadPairs"
      :to="page('teaching-assignments', { view: 'validation' })"
      link-label="Buka Pembagian Tugas Mengajar"
      data-testid="card-hours"
    >
      <template #default="{ data }">
        <p v-if="!data.pairs" class="text-muted">Struktur kurikulum atau kelas belum diisi.</p>
        <template v-else>
          <p class="dashboard-card__value">{{ formatNumber(data.missingHours) }} JP</p>
          <p v-if="!data.items.length">Tidak ada kekurangan JP.</p>
          <p v-else>
            belum terbagi: {{ formatNumber(data.unassigned) }} kelas-mapel belum ada guru,
            {{ formatNumber(data.under) }} kurang JP
          </p>
          <ul v-if="data.items.length" class="dashboard-card__list">
            <li v-for="item in data.items.slice(0, PREVIEW)" :key="pairKey(item)">
              {{ item.class.name }} · {{ item.subject.name }}: {{ item.assigned }} dari
              {{ item.allocated }} JP
            </li>
            <li v-if="data.items.length > PREVIEW">
              dan {{ formatNumber(data.items.length - PREVIEW) }} lainnya
            </li>
          </ul>
        </template>
      </template>
    </DashboardCard>

    <DashboardCard
      v-if="shown.queue"
      title="Perangkat menunggu verifikasi"
      icon="pi pi-inbox"
      :product="PRODUCT_ADMIN"
      :load="loadQueue"
      :to="page('learning-doc-review')"
      link-label="Buka Verifikasi Perangkat"
      data-testid="card-queue"
    >
      <template #default="{ data }">
        <p class="dashboard-card__value">{{ formatNumber(data.items.length) }}</p>
        <p v-if="!data.items.length">Tidak ada perangkat yang menunggu verifikasi.</p>
        <template v-else>
          <p>paling lama menunggu sejak {{ shortDate(data.items[0].submittedAt) }}</p>
          <p v-if="data.own" class="text-muted">
            {{
              data.own === data.items.length
                ? 'Semuanya milik Anda'
                : `${formatNumber(data.own)} di antaranya milik Anda`
            }}; perlu peninjau lain.
          </p>
          <ul class="dashboard-card__list">
            <li v-for="item in data.items.slice(0, PREVIEW)" :key="item.id">
              {{ item.docType.name }} · {{ targetLabel(item) }} · {{ item.teacher.name }}
            </li>
            <li v-if="data.items.length > PREVIEW">
              dan {{ formatNumber(data.items.length - PREVIEW) }} lainnya
            </li>
          </ul>
        </template>
      </template>
    </DashboardCard>
  </div>
</template>
