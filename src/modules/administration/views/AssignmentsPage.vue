<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import ProgressSpinner from 'primevue/progressspinner'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useNotify } from '@/shared/composables/useNotify'
import { useQueryState } from '@/shared/composables/useQueryState'
import {
  SchoolContextBar,
  semesterLabel as formatSemester,
  useSchoolContext,
} from '@/modules/academic'
import { useAuthStore, useCan } from '@/modules/auth'
import { useTeacherOptions } from '@/modules/classroom'
import { SemesterSwitcher, useTeachingOptions, useWorkingSemester } from '@/modules/teaching'
import * as api from '../api/assignment.api'
import { getSettings } from '../api/workload.api'
import AssignmentFormDialog from '../components/AssignmentFormDialog.vue'
import AssignmentList from '../components/AssignmentList.vue'
import AssignmentMatrix from '../components/AssignmentMatrix.vue'
import CellDialog from '../components/CellDialog.vue'
import CopyDialog from '../components/CopyDialog.vue'
import ImportDialog from '../components/ImportDialog.vue'
import SkDialog from '../components/SkDialog.vue'
import RealizationReport from '../components/RealizationReport.vue'
import ValidationPanel from '../components/ValidationPanel.vue'
import { useAdminAccess } from '../composables/useAdminAccess'
import {
  MENU_ASSIGNMENTS,
  MENU_CURRICULUM,
  MENU_WORKLOAD,
  PAIR_COMPLETE,
  ROLE_MAIN,
  ROLE_TEAM,
} from '../constants'
import { matrixRows, remainingHours } from '../utils/matrix'

const router = useRouter()
const auth = useAuthStore()
const { can, canWrite } = useAdminAccess(MENU_ASSIGNMENTS, { schoolOnly: true })
const canSettings = useCan(MENU_WORKLOAD)
const notify = useNotify()
const { confirmDelete } = useConfirm()

const { query, update } = useQueryState({
  school_id: { type: 'string' },
  semester: { type: 'string' },
  view: {
    type: 'string',
    options: ['matrix', 'list', 'validation', 'realization'],
    default: 'matrix',
  },
  grade: { type: 'string' },
  until: { type: 'string' },
  teacher_id: { type: 'string' },
  class_id: { type: 'string' },
  subject_id: { type: 'string' },
})
const school = useSchoolContext({ query, update })
const semester = useWorkingSemester({ query, update, school })
const options = useTeachingOptions(school, semester)
const teachers = useTeacherOptions(school.scopeId, school.ready)

const view = computed(() => query.value.view)
const grade = computed(() => Number(query.value.grade) || null)
const scope = () => ({ schoolId: school.scopeId.value, semesterId: semester.id.value })
const semesterName = computed(() => {
  const s = semester.current.value
  return s ? formatSemester(s.yearName, s.termName) : ''
})

// ---- Data ----
const EMPTY_MATRIX = { classes: [], subjects: [], cells: [] }
const EMPTY_REPORT = { summary: { pairs: 0 }, items: [] }
const matrix = ref(EMPTY_MATRIX)
const items = ref([])
const report = ref(EMPTY_REPORT)
const loading = ref(false)
const loadError = ref(null)
let seq = 0

// Matriks selalu dimuat: sumber sisa JP, tingkat, dan jumlah masalah untuk semua tampilan.
async function load() {
  const current = ++seq
  if (!semester.ready.value) return
  loading.value = true
  loadError.value = null
  try {
    const [nextMatrix, nextItems, nextReport] = await Promise.all([
      api.getMatrix(scope()),
      view.value === 'list'
        ? api.listAssignments({
            ...scope(),
            teacherId: query.value.teacher_id,
            classId: query.value.class_id,
            subjectId: query.value.subject_id,
            gradeLevel: grade.value,
          })
        : items.value,
      view.value === 'validation' ? api.getValidation(scope()) : report.value,
    ])
    if (current !== seq) return
    matrix.value = nextMatrix
    items.value = nextItems
    report.value = nextReport
  } catch (error) {
    if (current === seq) loadError.value = error
  } finally {
    if (current === seq) loading.value = false
  }
}

watch(
  () => [semester.ready.value, semester.id.value, school.scopeId.value],
  () => {
    matrix.value = EMPTY_MATRIX
    items.value = []
    report.value = EMPTY_REPORT
    load()
  },
  { immediate: true },
)
watch(
  () => [
    view.value,
    ...(view.value === 'list'
      ? [query.value.teacher_id, query.value.class_id, query.value.subject_id, query.value.grade]
      : []),
  ],
  load,
)

const problems = computed(() => matrix.value.cells.filter((c) => c.status !== PAIR_COMPLETE).length)
const views = computed(() => [
  { value: 'matrix', label: 'Matriks' },
  { value: 'list', label: 'Daftar' },
  { value: 'validation', label: problems.value ? `Validasi (${problems.value})` : 'Validasi' },
  { value: 'realization', label: 'Realisasi' },
])
const gradeOptions = computed(() =>
  [
    ...new Set([
      ...matrix.value.classes.map((c) => c.gradeLevel),
      ...(grade.value ? [grade.value] : []),
    ]),
  ]
    .sort((a, b) => a - b)
    .map((g) => ({ value: g, label: `Tingkat ${g}` })),
)
const filtered = computed(() =>
  Boolean(
    query.value.teacher_id || query.value.class_id || query.value.subject_id || query.value.grade,
  ),
)

// ---- Sel matriks ----
const selected = ref(null)
const cellVisible = ref(false)
const target = computed(() => {
  if (!selected.value) return null
  const classroom = matrix.value.classes.find((c) => c.id === selected.value.classId)
  const { subject } = selected.value
  if (!classroom) return null
  const [row] = matrixRows({
    classes: [classroom],
    subjects: [subject],
    cells: matrix.value.cells,
  })
  return { classroom, subject, cell: row.cells[0] }
})
function openCell(classId, subject) {
  selected.value = { classId, subject }
  cellVisible.value = true
}

// ---- Form penugasan ----
const form = ref({ visible: false, assignment: null, initial: {}, hint: '' })

function openCreate() {
  form.value = {
    visible: true,
    assignment: null,
    initial: {
      teacherId: query.value.teacher_id || null,
      role: ROLE_MAIN,
    },
    hint: '',
  }
}
function addToCell(existing) {
  const { classroom, subject, cell } = target.value
  const left = remainingHours(cell)
  form.value = {
    visible: true,
    assignment: null,
    initial: {
      classId: classroom.id,
      classroom,
      subjectId: subject.id,
      subject,
      hoursPerWeek: left || null,
      role: existing.some((a) => a.role === ROLE_MAIN) ? ROLE_TEAM : ROLE_MAIN,
    },
    hint: left === null ? '' : `Sisa ${left} dari ${cell.allocated} JP.`,
  }
}
function openEdit(assignment) {
  const cell = matrix.value.cells.find(
    (c) => c.classId === assignment.class.id && c.subjectId === assignment.subject.id,
  )
  const limit =
    cell && cell.allocated !== null ? cell.allocated - cell.assigned + assignment.hoursPerWeek : 0
  form.value = {
    visible: true,
    assignment,
    initial: {},
    hint: limit > 0 ? `Maksimal ${limit} JP sesuai alokasi.` : '',
  }
}
async function submit(values) {
  if (form.value.assignment) {
    await api.updateAssignment(form.value.assignment.id, values, scope())
    notify.success('Tugas mengajar diperbarui')
  } else {
    await api.createAssignment(values, scope())
    notify.success('Tugas mengajar ditambahkan')
  }
  await load()
}
async function remove(assignment) {
  const label = `${assignment.teacher.name} dari ${assignment.subject.name} ${assignment.class.name}`
  if (!(await confirmDelete(label))) return
  try {
    await api.deleteAssignment(assignment.id, scope())
    notify.success('Tugas mengajar dihapus')
  } catch (error) {
    notify.error(error)
  }
  await load()
}

// ---- Impor, salin, SK ----
const importVisible = ref(false)
const copyVisible = ref(false)
const skVisible = ref(false)
const sourceOptions = computed(() =>
  semester.options.value.filter((o) => o.value !== semester.id.value),
)
const loadSettings = async () =>
  canSettings.value.view ? getSettings({ schoolId: school.scopeId.value }) : null
</script>

<template>
  <div class="page">
    <PageHeader
      title="Pembagian Tugas Mengajar"
      description="Guru dan JP per minggu untuk setiap mapel di setiap kelas"
    >
      <template v-if="semester.ready.value" #actions>
        <Button
          label="Unduh SK"
          icon="pi pi-file-export"
          severity="secondary"
          outlined
          @click="skVisible = true"
        />
        <template v-if="can.create">
          <Button
            label="Impor"
            icon="pi pi-upload"
            severity="secondary"
            outlined
            @click="importVisible = true"
          />
          <Button
            label="Salin semester"
            icon="pi pi-copy"
            severity="secondary"
            outlined
            @click="copyVisible = true"
          />
          <Button
            label="Tambah"
            icon="pi pi-plus"
            :disabled="!canWrite"
            data-testid="assignment-add"
            @click="openCreate"
          />
        </template>
      </template>
    </PageHeader>

    <SchoolContextBar :context="school" />

    <template v-if="school.ready.value">
      <SemesterSwitcher :semester="semester" :inactive-locked="false" />
      <EmptyState
        v-if="!semester.calendar.loading.value && !semester.id.value"
        icon="pi pi-calendar"
        title="Belum ada semester aktif"
        description="Aktifkan atau pilih semester terlebih dahulu."
      />
      <Card v-else>
        <template #content>
          <div class="form-stack">
            <div class="toolbar">
              <SelectButton
                :model-value="view"
                :options="views"
                option-label="label"
                option-value="value"
                :allow-empty="false"
                aria-label="Tampilan"
                @update:model-value="(value) => update({ view: value })"
              />
              <Select
                v-if="view === 'matrix' || view === 'list'"
                class="toolbar__filter"
                :model-value="grade"
                :options="gradeOptions"
                option-label="label"
                option-value="value"
                placeholder="Semua tingkat"
                aria-label="Filter tingkat"
                show-clear
                @update:model-value="(value) => update({ grade: value ?? '' })"
              />
              <template v-if="view === 'list'">
                <Select
                  class="toolbar__filter"
                  :model-value="query.teacher_id || null"
                  :options="teachers.teachers.value"
                  option-label="label"
                  option-value="value"
                  placeholder="Semua guru"
                  aria-label="Filter guru"
                  filter
                  show-clear
                  @update:model-value="(value) => update({ teacher_id: value ?? '' })"
                />
                <Select
                  class="toolbar__filter"
                  :model-value="query.class_id || null"
                  :options="options.classOptions.value"
                  option-label="label"
                  option-value="value"
                  placeholder="Semua kelas"
                  aria-label="Filter kelas"
                  filter
                  show-clear
                  @update:model-value="(value) => update({ class_id: value ?? '' })"
                />
                <Select
                  class="toolbar__filter"
                  :model-value="query.subject_id || null"
                  :options="options.subjectOptions.value"
                  option-label="label"
                  option-value="value"
                  placeholder="Semua mapel"
                  aria-label="Filter mapel"
                  filter
                  show-clear
                  @update:model-value="(value) => update({ subject_id: value ?? '' })"
                />
              </template>
            </div>

            <RealizationReport
              v-if="view === 'realization'"
              :ready="semester.ready.value"
              :scope="scope()"
              :semester="semester.current.value"
              :until="query.until"
              @update:until="(value) => update({ until: value })"
            />
            <EmptyState
              v-else-if="loadError"
              icon="pi pi-exclamation-circle"
              title="Pembagian tugas tidak dapat dimuat"
              :description="loadError.message"
            >
              <Button label="Coba lagi" icon="pi pi-refresh" @click="load" />
            </EmptyState>
            <AssignmentList
              v-else-if="view === 'list'"
              :items="items"
              :loading="loading"
              :can="can"
              :can-write="canWrite"
              :filtered="filtered"
              @edit="openEdit"
              @remove="remove"
            />
            <div
              v-else-if="loading && !(view === 'matrix' ? matrix.subjects : report.items).length"
              class="center-block"
            >
              <ProgressSpinner style="width: 3rem" />
            </div>
            <ValidationPanel
              v-else-if="view === 'validation'"
              :report="report"
              :editable="can.create || can.update"
              :loading="loading"
              @select="(item) => openCell(item.class.id, item.subject)"
            />
            <EmptyState
              v-else-if="!matrix.classes.length"
              icon="pi pi-building"
              title="Belum ada kelas"
              description="Matriks terisi setelah kelas tahun pelajaran ini dibuat."
            />
            <EmptyState
              v-else-if="!matrix.subjects.length"
              icon="pi pi-sitemap"
              title="Struktur kurikulum belum diisi"
              description="Mapel muncul di matriks setelah JP per mapel diisi di Struktur Kurikulum."
            >
              <Button
                v-if="auth.can(MENU_CURRICULUM)"
                label="Buka Struktur Kurikulum"
                icon="pi pi-sitemap"
                @click="router.push({ name: 'curriculum-structure' })"
              />
            </EmptyState>
            <AssignmentMatrix
              v-else
              :matrix="matrix"
              :grade-level="grade"
              @select="({ classroom, subject }) => openCell(classroom.id, subject)"
            />
          </div>
        </template>
      </Card>
    </template>

    <CellDialog
      v-model:visible="cellVisible"
      :target="target"
      :can="can"
      :can-write="canWrite"
      :load="(pair) => api.listAssignments({ ...scope(), ...pair })"
      @add="addToCell"
      @edit="openEdit"
      @remove="remove"
    />
    <AssignmentFormDialog
      v-model:visible="form.visible"
      :assignment="form.assignment"
      :initial="form.initial"
      :hours-hint="form.hint"
      :teacher-options="teachers.teachers.value"
      :class-options="options.classOptions.value"
      :subject-options="options.subjectOptions.value"
      :submit="submit"
    />
    <ImportDialog
      v-model:visible="importVisible"
      :semester-label="semesterName"
      :can-write="canWrite"
      :load-template="() => api.downloadImportTemplate(scope())"
      :preview="(file) => api.previewImport(file, scope())"
      :apply="(file) => api.applyImport(file, scope())"
      @applied="load"
    />
    <CopyDialog
      v-model:visible="copyVisible"
      :target-label="semesterName"
      :source-options="sourceOptions"
      :can-write="canWrite"
      :preview="(values) => api.previewCopy(values, scope())"
      :apply="(values) => api.applyCopy(values, scope())"
      @applied="load"
    />
    <SkDialog
      v-model:visible="skVisible"
      :semester-label="semesterName"
      :load-settings="loadSettings"
      :download="(values) => api.exportSk(values, { ...scope(), semesterLabel: semesterName })"
    />
  </div>
</template>
