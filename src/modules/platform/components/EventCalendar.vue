<script setup>
import { computed } from 'vue'
import Button from 'primevue/button'
import { monthLabel, shiftMonth } from '@/shared/utils/date'
import { formatNumber } from '@/shared/utils/format'
import { calendarCells } from '../utils/calendar'

/** Kalender satu bulan berisi event ujian semua sekolah; klik tanggal untuk rinciannya. */
const month = defineModel('month', { type: String, required: true })
const selected = defineModel('selected', { type: String, default: '' })
const props = defineProps({
  events: { type: Array, required: true },
  days: { type: Array, required: true },
  today: { type: String, default: '' },
  loading: { type: Boolean, default: false },
})

const MAX_EVENTS = 2
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const cells = computed(() => calendarCells(month.value, props.events, props.days))

const describe = (cell) =>
  `${cell.day} ${monthLabel(month.value)}: ${cell.events.length} event, puncak ${formatNumber(cell.load?.peakConcurrent ?? 0)} peserta`
</script>

<template>
  <div class="month-calendar" :class="{ 'is-loading': loading }">
    <div class="month-calendar__head">
      <Button
        icon="pi pi-angle-left"
        severity="secondary"
        text
        rounded
        aria-label="Bulan sebelumnya"
        @click="month = shiftMonth(month, -1)"
      />
      <strong class="month-calendar__title">{{ monthLabel(month) }}</strong>
      <Button
        icon="pi pi-angle-right"
        severity="secondary"
        text
        rounded
        aria-label="Bulan berikutnya"
        data-testid="calendar-next"
        @click="month = shiftMonth(month, 1)"
      />
    </div>
    <div class="month-calendar__grid">
      <span v-for="name in WEEKDAYS" :key="name" class="month-calendar__weekday">{{ name }}</span>
      <template v-for="(cell, index) in cells" :key="cell?.date ?? `x${index}`">
        <span v-if="!cell" />
        <button
          v-else
          type="button"
          class="event-day"
          :class="{
            'has-events': cell.events.length,
            'is-today': cell.date === today,
            'is-selected': cell.date === selected,
          }"
          :aria-label="describe(cell)"
          :aria-pressed="cell.date === selected"
          :data-testid="`day-${cell.date}`"
          @click="selected = cell.date"
        >
          <span class="event-day__number">{{ cell.day }}</span>
          <span
            v-for="event in cell.events.slice(0, MAX_EVENTS)"
            :key="event.id"
            class="event-day__event"
            :class="{ 'is-pending': event.status !== 'active' }"
            >{{ event.schoolName }}</span
          >
          <span v-if="cell.events.length > MAX_EVENTS" class="event-day__more"
            >+{{ cell.events.length - MAX_EVENTS }} lagi</span
          >
          <span v-if="cell.load?.peakConcurrent" class="event-day__load"
            >≤ {{ formatNumber(cell.load.peakConcurrent) }}</span
          >
        </button>
      </template>
    </div>
  </div>
</template>
