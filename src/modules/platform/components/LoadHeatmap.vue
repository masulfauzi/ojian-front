<script setup>
import { computed } from 'vue'
import { formatDate, formatNumber } from '@/shared/utils/format'
import { loadGrid, loadLevel } from '../utils/calendar'

/** Perkiraan peserta serentak per hari dan jam. Angka selalu tertulis, warna hanya penegas. */
const props = defineProps({
  days: { type: Array, required: true },
  timezone: { type: String, required: true },
})

const grid = computed(() => loadGrid(props.days, props.timezone))
const hourLabel = (hour) => `${String(hour).padStart(2, '0')}.00`
</script>

<template>
  <div class="matrix-scroll">
    <table class="load-grid" data-testid="load-grid">
      <thead>
        <tr>
          <th scope="col">Tanggal</th>
          <th v-for="hour in grid.hours" :key="hour" scope="col">{{ hourLabel(hour) }}</th>
          <th scope="col">Puncak</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in grid.rows" :key="row.date">
          <th scope="row">
            {{ formatDate(row.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}
          </th>
          <td
            v-for="(value, index) in row.cells"
            :key="index"
            :class="`load-${loadLevel(value, grid.max)}`"
          >
            {{ value ? formatNumber(value) : '–' }}
          </td>
          <td>
            <strong>{{ formatNumber(row.peak) }}</strong>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
