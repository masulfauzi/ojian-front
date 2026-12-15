<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useLoader } from '@/shared/composables/useLoader'
import { useQueryState } from '@/shared/composables/useQueryState'
import { formatDate, formatNumber } from '@/shared/utils/format'
import { formatZoned, toZonedISO } from '@/shared/utils/zonedTime'
import { useCan } from '@/modules/auth'
import { EventStatusTag, eventCategoryLabel } from '@/modules/examevent'
import { getExamCalendar } from '../api/console.api'
import EventCalendar from '../components/EventCalendar.vue'
import LoadHeatmap from '../components/LoadHeatmap.vue'
import { MENU_SCHOOLS } from '../constants'
import { eventsOn, monthRange } from '../utils/calendar'

const canSchools = useCan(MENU_SCHOOLS)
// Kalender memakai tanggal WIB, sama dengan backend.
const today = toZonedISO(new Date().toISOString()).slice(0, 10)

const { query, update, isActiveRoute } = useQueryState({ month: { type: 'string' } })
const month = computed({
  get: () =>
    /^\d{4}-(0[1-9]|1[0-2])$/.test(query.value.month) ? query.value.month : today.slice(0, 7),
  set: (value) => update({ month: value === today.slice(0, 7) ? '' : value }),
})
const selected = ref('')

const { data, loading, error, load } = useLoader(() => getExamCalendar(monthRange(month.value)))
watch(
  month,
  () => {
    if (!isActiveRoute()) return
    selected.value = ''
    load({ keep: true })
  },
  { immediate: true },
)

const events = computed(() =>
  selected.value ? eventsOn(data.value.events, selected.value) : data.value.events,
)
const dayLoad = computed(() => data.value.days.find((d) => d.date === selected.value) ?? null)
const day = { dateStyle: 'medium' }
</script>

<template>
  <div class="page">
    <PageHeader
      title="Kalender Ujian"
      description="Event aktif dan menunggu pembayaran semua sekolah, dalam WIB"
    />
    <EmptyState
      v-if="error"
      icon="pi pi-exclamation-circle"
      title="Kalender tidak dapat dimuat"
      :description="error.message"
    >
      <Button label="Coba lagi" icon="pi pi-refresh" @click="load({ keep: true })" />
    </EmptyState>
    <div v-else-if="!data" class="center-block"><ProgressSpinner style="width: 3rem" /></div>
    <template v-else>
      <Card>
        <template #content>
          <EventCalendar
            v-model:month="month"
            v-model:selected="selected"
            :events="data.events"
            :days="data.days"
            :today="today"
            :loading="loading"
          />
        </template>
      </Card>

      <Card>
        <template #title>{{ selected ? formatDate(selected) : 'Event bulan ini' }}</template>
        <template v-if="dayLoad" #subtitle>
          {{ formatNumber(dayLoad.schedules) }} jadwal di
          {{ formatNumber(dayLoad.schools) }} sekolah, paling banyak
          {{ formatNumber(dayLoad.peakConcurrent) }} peserta serentak
        </template>
        <template #content>
          <DataTable
            :value="events"
            data-key="id"
            size="small"
            striped-rows
            :paginator="events.length > 10"
            :rows="10"
            data-testid="calendar-events"
          >
            <template #empty>
              <EmptyState icon="pi pi-calendar" title="Tidak ada event ujian" />
            </template>
            <Column header="Sekolah">
              <template #body="{ data: event }">
                <RouterLink
                  v-if="canSchools.view"
                  :to="{ name: 'platform-school', params: { id: event.schoolId } }"
                  class="link-strong"
                  >{{ event.schoolName }}</RouterLink
                >
                <template v-else>{{ event.schoolName }}</template>
              </template>
            </Column>
            <Column header="Event">
              <template #body="{ data: event }">
                {{ event.name }}
                <div class="text-muted">{{ eventCategoryLabel(event.category) }}</div>
              </template>
            </Column>
            <Column header="Tanggal">
              <template #body="{ data: event }"
                >{{ formatDate(event.startsOn, day) }} –
                {{ formatDate(event.endsOn, day) }}</template
              >
            </Column>
            <Column header="Peserta">
              <template #body="{ data: event }">{{ formatNumber(event.participants) }}</template>
            </Column>
            <Column header="Status">
              <template #body="{ data: event }"><EventStatusTag :status="event.status" /></template>
            </Column>
          </DataTable>
        </template>
      </Card>

      <Card>
        <template #title>Perkiraan peserta serentak</template>
        <template #content>
          <div class="form-stack">
            <Message severity="info" :closable="false" data-testid="forecast-note">
              Angka ini <strong>batas atas</strong>, bukan ramalan jumlah pasti. Semua peserta
              jadwal dihitung di setiap jam selama jadwal dibuka, walaupun mereka mengerjakan lebih
              singkat.
            </Message>
            <p v-if="data.peak" data-testid="forecast-peak">
              Puncak bulan ini paling banyak
              <strong>{{ formatNumber(data.peak.participants) }} peserta</strong>, mulai
              {{ formatZoned(data.peak.hour, data.timezone) }}.
            </p>
            <LoadHeatmap v-if="data.peak" :days="data.days" :timezone="data.timezone" />
            <EmptyState
              v-else
              icon="pi pi-chart-bar"
              title="Belum ada jadwal dengan peserta"
              description="Perkiraan muncul setelah sekolah membuat jadwal ujian dan pesertanya terdaftar."
            />
          </div>
        </template>
      </Card>
    </template>
  </div>
</template>
