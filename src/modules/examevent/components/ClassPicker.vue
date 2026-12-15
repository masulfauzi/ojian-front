<script setup>
import { computed } from 'vue'
import { useField } from 'vee-validate'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'

// Pilihan kelas sasaran, dikelompokkan per tingkat. Nilai field: daftar id kelas.
const props = defineProps({
  name: { type: String, required: true },
  /** [{ id, name, gradeLevel }] */
  classes: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false },
})

const { value, errorMessage } = useField(() => props.name)

const grades = computed(() => {
  const map = new Map()
  for (const item of props.classes) {
    if (!map.has(item.gradeLevel)) map.set(item.gradeLevel, [])
    map.get(item.gradeLevel).push(item)
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a ?? 0) - (b ?? 0))
    .map(([level, classes]) => ({ level, classes, ids: classes.map((c) => c.id) }))
})

const isFull = (grade) => grade.ids.every((id) => value.value?.includes(id))

function toggleGrade(grade) {
  const current = value.value ?? []
  value.value = isFull(grade)
    ? current.filter((id) => !grade.ids.includes(id))
    : [...new Set([...current, ...grade.ids])]
}
</script>

<template>
  <div class="form-stack">
    <fieldset v-for="grade in grades" :key="grade.level" class="class-picker">
      <legend class="toolbar">
        <strong>Tingkat {{ grade.level ?? '-' }}</strong>
        <Button
          v-if="!disabled"
          type="button"
          :label="isFull(grade) ? 'Kosongkan' : 'Pilih semua'"
          size="small"
          text
          @click="toggleGrade(grade)"
        />
      </legend>
      <div class="class-picker__items">
        <label v-for="item in grade.classes" :key="item.id" class="form-switch">
          <Checkbox v-model="value" :value="item.id" :disabled="disabled" />
          {{ item.name }}
        </label>
      </div>
    </fieldset>
    <small v-if="errorMessage" class="form-field__error" role="alert">{{ errorMessage }}</small>
  </div>
</template>
