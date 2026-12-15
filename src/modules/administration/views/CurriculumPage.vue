<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import InputText from 'primevue/inputtext'
import ProgressSpinner from 'primevue/progressspinner'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useNotify } from '@/shared/composables/useNotify'
import { useQueryState } from '@/shared/composables/useQueryState'
import { SchoolContextBar, useAcademicCalendar, useSchoolContext } from '@/modules/academic'
import { useAuthStore } from '@/modules/auth'
import { listClassOptions } from '@/modules/classroom'
import { listSubjectOptions } from '@/modules/subject'
import { deleteAllocation, listAllocations, saveAllocations } from '../api/curriculum.api'
import { useAdminAccess } from '../composables/useAdminAccess'
import { MAX_GRADE, MENU_CURRICULUM } from '../constants'
import {
  buildSavePlan,
  bulkErrors,
  cellKey,
  diffGrid,
  draftOf,
  gradeTotal,
  savedCells,
} from '../utils/curriculumGrid'

const auth = useAuthStore()
const { can, canWrite } = useAdminAccess(MENU_CURRICULUM)
const notify = useNotify()
const { ask } = useConfirm()

const { query, update } = useQueryState({
  school_id: { type: 'string' },
  year: { type: 'string' },
})
const school = useSchoolContext({ query, update })
const calendar = useAcademicCalendar(school.scopeId, school.ready)

const yearId = computed(() => {
  const known = calendar.yearOf(query.value.year)
  return (
    known?.id ??
    calendar.activeSemester.value?.academicYearId ??
    calendar.years.value[0]?.id ??
    null
  )
})
const yearOptions = computed(() =>
  calendar.years.value.map((y) => ({
    value: y.id,
    label: y.id === calendar.activeSemester.value?.academicYearId ? `${y.name} (aktif)` : y.name,
  })),
)

// ---- Data ----
const saved = ref({})
const draft = ref({})
const subjects = ref([])
const classGrades = ref([])
const addedGrades = ref([])
const serverErrors = ref({})
const loading = ref(false)
const loadError = ref(null)
const saving = ref(false)
let seq = 0

async function load() {
  const current = ++seq
  saved.value = {}
  draft.value = {}
  serverErrors.value = {}
  loadError.value = null
  if (!yearId.value) return
  loading.value = true
  try {
    const schoolId = school.scopeId.value
    const academicYearId = yearId.value
    const [allocations, subjectList, classes] = await Promise.all([
      listAllocations({ schoolId, academicYearId }),
      auth.can('subjects') ? listSubjectOptions({ schoolId }) : [],
      // Hanya untuk menentukan tingkat yang ditampilkan; tanpa kelas, tingkat ditambah manual.
      auth.can('classes') ? listClassOptions({ schoolId, academicYearId }).catch(() => []) : [],
    ])
    if (current !== seq) return
    saved.value = savedCells(allocations)
    draft.value = draftOf(saved.value)
    classGrades.value = classes.map((c) => c.gradeLevel)
    const allocated = new Map(allocations.map((a) => [a.subject.id, a.subject]))
    const listed = new Set(subjectList.map((s) => s.id))
    subjects.value = [
      ...subjectList.filter((s) => s.isActive || allocated.has(s.id)),
      ...[...allocated.values()]
        .filter((s) => !listed.has(s.id))
        .map((s) => ({ ...s, isActive: true })),
    ].sort((a, b) => a.name.localeCompare(b.name, 'id'))
  } catch (error) {
    if (current === seq) loadError.value = error
  } finally {
    if (current === seq) loading.value = false
  }
}
watch(
  [yearId, school.scopeId],
  () => {
    addedGrades.value = []
    load()
  },
  { immediate: true },
)

const grades = computed(() =>
  [
    ...new Set([
      ...classGrades.value,
      ...Object.values(saved.value).map((c) => c.gradeLevel),
      ...addedGrades.value,
    ]),
  ].sort((a, b) => a - b),
)
const gradeOptions = computed(() =>
  Array.from({ length: MAX_GRADE }, (_, i) => i + 1)
    .filter((g) => !grades.value.includes(g))
    .map((g) => ({ value: g, label: `Tingkat ${g}` })),
)
const addGrade = (grade) => grade && (addedGrades.value = [...addedGrades.value, grade])

// ---- Isian ----
const diff = computed(() => diffGrid(saved.value, draft.value))
const changedKeys = computed(
  () =>
    new Set(
      [...diff.value.changed, ...diff.value.removed].map((c) => cellKey(c.gradeLevel, c.subjectId)),
    ),
)
const hasInvalid = computed(() => Object.keys(diff.value.invalid).length > 0)
const editable = computed(() => can.value.create && canWrite.value)
const errorOf = (key) => diff.value.invalid[key] ?? serverErrors.value[key]

function setCell(key, text) {
  draft.value = { ...draft.value, [key]: text }
  if (serverErrors.value[key]) {
    const { [key]: _removed, ...rest } = serverErrors.value
    serverErrors.value = rest
  }
}
function reset() {
  draft.value = draftOf(saved.value)
  serverErrors.value = {}
}

async function save() {
  const inactive = new Set(subjects.value.filter((s) => !s.isActive).map((s) => s.id))
  const plan = buildSavePlan(saved.value, draft.value, inactive)
  const scope = { schoolId: school.scopeId.value, academicYearId: yearId.value }
  saving.value = true
  serverErrors.value = {}
  let bulkDone = false
  try {
    if (plan.bulk) {
      await saveAllocations(plan.bulk, scope)
      bulkDone = true
    }
    for (const id of plan.deletes) {
      await deleteAllocation(id, scope)
      bulkDone = true
    }
    notify.success('Struktur kurikulum disimpan')
    await load()
  } catch (error) {
    serverErrors.value = bulkDone ? {} : bulkErrors(error.fieldErrors, plan.bulk?.items ?? [])
    notify.error(error)
    // Sebagian sudah tersimpan: tampilkan keadaan sebenarnya.
    if (bulkDone) await load()
  } finally {
    saving.value = false
  }
}

// ---- Perubahan belum disimpan ----
const confirmLeave = () =>
  ask({
    header: 'Perubahan belum disimpan',
    message: 'JP yang diubah belum disimpan. Buang perubahan ini?',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Buang perubahan',
    danger: true,
  })
// Select menyimpan pilihan sendiri; dibuat ulang bila perpindahan dibatalkan.
const selectKey = ref(0)

onBeforeRouteLeave(() => !diff.value.dirty || confirmLeave())
onBeforeRouteUpdate(async (to, from) => {
  const moved = ['year', 'school_id'].some((k) => (to.query[k] ?? '') !== (from.query[k] ?? ''))
  if (!moved || !diff.value.dirty || (await confirmLeave())) return true
  selectKey.value += 1
  return false
})
function beforeUnload(event) {
  if (diff.value.dirty) event.preventDefault()
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>

<template>
  <div class="page">
    <PageHeader
      title="Struktur Kurikulum"
      description="Jam pelajaran (JP) per minggu untuk setiap mapel di setiap tingkat"
    >
      <template v-if="school.ready.value && can.create && yearId" #actions>
        <Button
          label="Batalkan"
          severity="secondary"
          text
          :disabled="!diff.dirty || saving"
          data-testid="curriculum-reset"
          @click="reset"
        />
        <Button
          label="Simpan"
          icon="pi pi-check"
          :loading="saving"
          :disabled="!canWrite || !diff.dirty || hasInvalid || saving"
          data-testid="curriculum-save"
          @click="save"
        />
      </template>
    </PageHeader>

    <SchoolContextBar :key="selectKey" :context="school" />

    <template v-if="school.ready.value">
      <div class="toolbar">
        <Select
          :key="selectKey"
          class="toolbar__filter--wide"
          :model-value="yearId"
          :options="yearOptions"
          option-label="label"
          option-value="value"
          placeholder="Tahun pelajaran"
          aria-label="Tahun pelajaran"
          :loading="calendar.loading.value"
          :disabled="saving"
          @update:model-value="(value) => update({ year: value ?? '' })"
        />
        <Select
          v-if="editable && yearId && !loading"
          class="toolbar__filter"
          :model-value="null"
          :options="gradeOptions"
          option-label="label"
          option-value="value"
          placeholder="Tambah tingkat"
          aria-label="Tambah tingkat"
          @update:model-value="addGrade"
        />
        <Tag
          v-if="diff.dirty"
          severity="warn"
          icon="pi pi-pencil"
          :value="`${diff.count} perubahan belum disimpan`"
          data-testid="curriculum-dirty"
        />
      </div>

      <div v-if="loading || calendar.loading.value" class="center-block">
        <ProgressSpinner style="width: 3rem" />
      </div>
      <EmptyState
        v-else-if="loadError || calendar.error.value"
        icon="pi pi-exclamation-circle"
        title="Struktur kurikulum tidak dapat dimuat"
        :description="(loadError ?? calendar.error.value).message"
      >
        <Button
          label="Coba lagi"
          icon="pi pi-refresh"
          @click="loadError ? load() : calendar.reload()"
        />
      </EmptyState>
      <EmptyState
        v-else-if="!yearId"
        icon="pi pi-calendar"
        title="Belum ada tahun pelajaran"
        description="Buat tahun pelajaran terlebih dahulu."
      />
      <EmptyState
        v-else-if="!subjects.length"
        icon="pi pi-book"
        title="Belum ada mata pelajaran"
        description="Tambahkan mata pelajaran terlebih dahulu."
      />
      <EmptyState
        v-else-if="!grades.length"
        icon="pi pi-sitemap"
        title="Belum ada tingkat"
        :description="
          editable
            ? 'Tingkat muncul dari kelas di tahun pelajaran ini, atau pilih lewat Tambah tingkat.'
            : 'Tingkat muncul dari kelas di tahun pelajaran ini.'
        "
      />
      <Card v-else>
        <template #content>
          <div class="assign-scroll">
            <table class="curriculum-grid">
              <thead>
                <tr>
                  <th scope="col" class="curriculum-grid__subject">Mata pelajaran</th>
                  <th v-for="grade in grades" :key="grade" scope="col">Tingkat {{ grade }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="subject in subjects" :key="subject.id">
                  <th scope="row" class="curriculum-grid__subject">
                    {{ subject.name }}
                    <Tag v-if="!subject.isActive" value="Nonaktif" severity="secondary" />
                  </th>
                  <td
                    v-for="grade in grades"
                    :key="grade"
                    :class="{ 'is-changed': changedKeys.has(cellKey(grade, subject.id)) }"
                  >
                    <span v-if="!can.create" :data-testid="`jp-text-${grade}-${subject.id}`">{{
                      draft[cellKey(grade, subject.id)] || '–'
                    }}</span>
                    <div v-else class="curriculum-grid__cell">
                      <InputText
                        :model-value="draft[cellKey(grade, subject.id)] ?? ''"
                        inputmode="numeric"
                        maxlength="3"
                        placeholder="–"
                        :disabled="!editable || saving || !subject.isActive"
                        :invalid="Boolean(errorOf(cellKey(grade, subject.id)))"
                        :aria-label="`JP ${subject.name} tingkat ${grade}`"
                        :data-testid="`jp-${grade}-${subject.id}`"
                        @update:model-value="(text) => setCell(cellKey(grade, subject.id), text)"
                      />
                      <Button
                        v-if="!subject.isActive && editable && draft[cellKey(grade, subject.id)]"
                        icon="pi pi-times"
                        severity="secondary"
                        text
                        rounded
                        size="small"
                        :aria-label="`Hapus JP ${subject.name} tingkat ${grade}`"
                        @click="setCell(cellKey(grade, subject.id), '')"
                      />
                    </div>
                    <small
                      v-if="errorOf(cellKey(grade, subject.id))"
                      class="form-field__error"
                      role="alert"
                      >{{ errorOf(cellKey(grade, subject.id)) }}</small
                    >
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" class="curriculum-grid__subject">Total JP per minggu</th>
                  <td v-for="grade in grades" :key="grade" :data-testid="`total-${grade}`">
                    {{ gradeTotal(draft, grade) }}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p class="text-muted form-note">
            <template v-if="can.create">
              Kosongkan sel bila mapel tidak diajarkan di tingkat itu. Tugas mengajar yang sudah ada
              tidak ikut berubah; selisihnya terlihat di Pembagian Tugas Mengajar.
            </template>
            <template v-else>
              Selisih dengan tugas mengajar terlihat di Pembagian Tugas Mengajar.
            </template>
          </p>
        </template>
      </Card>
    </template>
  </div>
</template>
