<script setup>
import { computed } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import ProgressSpinner from 'primevue/progressspinner'
import BaseChart from '@/shared/components/BaseChart.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useLoader } from '@/shared/composables/useLoader'
import { formatDate, formatNumber, formatRupiah } from '@/shared/utils/format'
import { formatZoned } from '@/shared/utils/zonedTime'
import { useCan } from '@/modules/auth'
import { lastValidDate, ownDate, productLabel } from '@/modules/billing'
import { getDashboard } from '../api/console.api'
import StatCard from '../components/StatCard.vue'
import {
  MENU_CALENDAR,
  MENU_INVOICES,
  MENU_SCHOOLS,
  PAID_PRODUCTS,
  sourceLabel,
} from '../constants'

const canSchools = useCan(MENU_SCHOOLS)
const canInvoices = useCan(MENU_INVOICES)
const canCalendar = useCan(MENU_CALENDAR)
const { data, loading, error, load } = useLoader(getDashboard)
load()

const link = (allowed, name, query = {}) => (allowed ? { name, query } : null)
const schools = (query) => link(canSchools.value.view, 'platform-schools', query)
const unpaid = computed(() =>
  link(canInvoices.value.view, 'platform-invoices', { status: 'unpaid' }),
)
const calendar = computed(() => link(canCalendar.value.view, 'platform-exam-calendar'))

const chart = computed(() => ({
  labels: PAID_PRODUCTS.map((p) => p.label),
  datasets: [
    ['Bulan ini', data.value.revenue.monthByProduct, '#38bdf8'],
    ['Semester ini', data.value.revenue.semesterByProduct, '#10b981'],
  ].map(([label, values, backgroundColor]) => ({
    label,
    data: PAID_PRODUCTS.map((p) => values[p.value]),
    backgroundColor,
  })),
}))
const chartOptions = {
  scales: {
    // Tanpa pendapatan, sumbu tidak menampilkan pecahan rupiah.
    y: { beginAtZero: true, ticks: { precision: 0, callback: (value) => formatRupiah(value) } },
  },
  plugins: {
    tooltip: {
      callbacks: { label: (item) => `${item.dataset.label}: ${formatRupiah(item.parsed.y)}` },
    },
  },
}
const day = { dateStyle: 'medium' }
</script>

<template>
  <div class="page">
    <PageHeader
      title="Dasbor Platform"
      :description="data ? `Keadaan ${formatZoned(data.generatedAt)}` : ''"
    >
      <template #actions>
        <Button
          label="Muat ulang"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          :loading="loading"
          @click="load({ keep: true })"
        />
      </template>
    </PageHeader>

    <EmptyState
      v-if="error && !data"
      icon="pi pi-exclamation-circle"
      title="Dasbor tidak dapat dimuat"
      :description="error.message"
    />
    <div v-else-if="!data" class="center-block"><ProgressSpinner style="width: 3rem" /></div>
    <template v-else>
      <section class="form-stack" aria-labelledby="dash-schools">
        <h2 id="dash-schools" class="form-section-title">Sekolah</h2>
        <div class="stat-grid" data-testid="dash-schools">
          <StatCard
            label="Semua sekolah"
            :value="formatNumber(data.schools.total)"
            :to="schools()"
          />
          <StatCard
            label="Aktif"
            tone="success"
            :value="formatNumber(data.schools.active)"
            :to="schools({ is_active: 'true' })"
          />
          <StatCard
            label="Nonaktif"
            :value="formatNumber(data.schools.inactive)"
            :to="schools({ is_active: 'false' })"
          />
          <StatCard
            label="Uji coba berjalan"
            tone="info"
            :value="formatNumber(data.schools.trial)"
            :to="schools({ trial: 'active' })"
          />
        </div>
        <h2 class="form-section-title">Sekolah berbayar</h2>
        <div class="stat-grid" data-testid="dash-paying">
          <StatCard
            v-for="p in PAID_PRODUCTS"
            :key="p.value"
            :label="p.label"
            :value="formatNumber(data.paying[p.value])"
            :hint="p.value === 'exam' ? 'Event lunas semester ini' : 'Langganan berbayar aktif'"
          />
        </div>
      </section>

      <div class="grid-2">
        <Card>
          <template #title>Pendapatan</template>
          <template #content>
            <div class="form-stack">
              <div class="stat-grid" data-testid="dash-revenue">
                <StatCard
                  label="Bulan ini"
                  :value="formatRupiah(data.revenue.month)"
                  :hint="`Sejak ${formatDate(ownDate(data.revenue.monthStart), day)}`"
                />
                <StatCard
                  label="Semester ini"
                  :value="formatRupiah(data.revenue.semester)"
                  :hint="`Sejak ${formatDate(ownDate(data.revenue.semesterStart), day)}`"
                />
              </div>
              <BaseChart type="bar" :data="chart" :options="chartOptions" height="14rem" />
            </div>
          </template>
        </Card>
        <div class="form-stack">
          <Card>
            <template #title>Tagihan belum dibayar</template>
            <template #content>
              <div class="stat-grid" data-testid="dash-unpaid">
                <StatCard
                  label="Belum dibayar"
                  :value="formatRupiah(data.unpaid.total)"
                  :hint="`${formatNumber(data.unpaid.count)} invoice`"
                  :to="unpaid"
                />
                <StatCard
                  label="Lewat jatuh tempo"
                  :tone="data.unpaid.overdueCount ? 'danger' : ''"
                  :value="formatRupiah(data.unpaid.overdueTotal)"
                  :hint="`${formatNumber(data.unpaid.overdueCount)} invoice`"
                  :to="unpaid"
                />
              </div>
            </template>
          </Card>
          <Card>
            <template #title>Ujian</template>
            <template #content>
              <div class="stat-grid" data-testid="dash-exams">
                <StatCard
                  label="Berlangsung hari ini"
                  :value="formatNumber(data.exams.activeNow)"
                  hint="event"
                  :to="calendar"
                />
                <StatCard
                  label="Mulai dalam 30 hari"
                  :value="formatNumber(data.exams.upcoming)"
                  hint="event"
                  :to="calendar"
                />
                <StatCard
                  label="Peserta 30 hari ke depan"
                  :value="formatNumber(data.exams.participantsNext)"
                  hint="event aktif yang lunas"
                />
              </div>
            </template>
          </Card>
        </div>
      </div>

      <Card>
        <template #title>Langganan berakhir dalam 30 hari</template>
        <template #content>
          <DataTable
            :value="data.expiring"
            data-key="id"
            size="small"
            striped-rows
            :paginator="data.expiring.length > 10"
            :rows="10"
            data-testid="dash-expiring"
          >
            <template #empty>
              <EmptyState icon="pi pi-check-circle" title="Tidak ada yang segera berakhir" />
            </template>
            <Column header="Sekolah">
              <template #body="{ data: row }">
                <RouterLink
                  v-if="canSchools.view"
                  :to="{ name: 'platform-school', params: { id: row.schoolId } }"
                  class="link-strong"
                  >{{ row.schoolName }}</RouterLink
                >
                <template v-else>{{ row.schoolName }}</template>
              </template>
            </Column>
            <Column header="Produk">
              <template #body="{ data: row }">{{ productLabel(row.product) }}</template>
            </Column>
            <Column header="Sumber">
              <template #body="{ data: row }">{{ sourceLabel(row.source) }}</template>
            </Column>
            <Column header="Hari terakhir">
              <template #body="{ data: row }">{{
                formatDate(lastValidDate(row.validUntil), day)
              }}</template>
            </Column>
          </DataTable>
        </template>
      </Card>
    </template>
  </div>
</template>
