<script setup>
import { computed } from 'vue'
import { PAIR_STATUSES, ROLE_MAIN } from '../constants'
import { matrixRows, pairHours, pairLabel, pairStatus } from '../utils/matrix'

/** Matriks kelas × mapel. Kolom kelas dan baris mapel tetap terlihat saat digulir. */
const props = defineProps({
  /** Hasil `getMatrix()`. */
  matrix: { type: Object, required: true },
  /** Hanya tingkat ini (null = semua). */
  gradeLevel: { type: Number, default: null },
})
const emit = defineEmits(['select'])

const rows = computed(() => {
  const all = matrixRows(props.matrix)
  return props.gradeLevel ? all.filter((row) => row.gradeLevel === props.gradeLevel) : all
})
const select = (row, index) =>
  emit('select', { classroom: row, subject: props.matrix.subjects[index], cell: row.cells[index] })
</script>

<template>
  <div class="form-stack">
    <ul class="assign-legend" aria-label="Keterangan status">
      <li v-for="status in PAIR_STATUSES" :key="status.value" :class="`is-${status.value}`">
        <i :class="status.icon" aria-hidden="true" /> {{ status.label }}
      </li>
    </ul>
    <div class="assign-scroll" tabindex="0" role="region" aria-label="Matriks kelas dan mapel">
      <table class="assign-matrix">
        <thead>
          <tr>
            <th scope="col" class="assign-matrix__class">Kelas</th>
            <th v-for="subject in matrix.subjects" :key="subject.id" scope="col">
              {{ subject.name }}
              <div class="text-muted">{{ subject.code }}</div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <th scope="row" class="assign-matrix__class">{{ row.name }}</th>
            <td v-for="(cell, index) in row.cells" :key="cell.subjectId">
              <button
                type="button"
                :class="['assign-cell', `is-${cell.status ?? 'empty'}`]"
                :data-testid="`cell-${row.id}-${cell.subjectId}`"
                @click="select(row, index)"
              >
                <span class="visually-hidden"
                  >{{ matrix.subjects[index].name }} {{ row.name }}:</span
                >
                <span class="assign-cell__status">
                  <i :class="pairStatus(cell.status).icon" aria-hidden="true" />
                  {{ pairLabel(cell) }}
                </span>
                <span
                  v-for="teacher in cell.teachers"
                  :key="teacher.id"
                  class="assign-cell__teacher"
                >
                  {{ teacher.name }} · {{ teacher.hours }} JP<template
                    v-if="teacher.role !== ROLE_MAIN"
                  >
                    (tim)</template
                  >
                </span>
                <span v-if="cell.status" class="assign-cell__hours">{{ pairHours(cell) }}</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
