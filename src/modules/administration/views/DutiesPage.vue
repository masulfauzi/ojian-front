<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusTag from '@/shared/components/StatusTag.vue'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useNotify } from '@/shared/composables/useNotify'
import { useQueryState } from '@/shared/composables/useQueryState'
import { formatNumber } from '@/shared/utils/format'
import { SchoolContextBar, useSchoolContext } from '@/modules/academic'
import { useTeacherOptions } from '@/modules/classroom'
import { SemesterSwitcher, useWorkingSemester } from '@/modules/teaching'
import * as api from '../api/duty.api'
import DutyDialog from '../components/DutyDialog.vue'
import DutyTypeDialog from '../components/DutyTypeDialog.vue'
import { useAdminAccess } from '../composables/useAdminAccess'
import { MENU_DUTIES } from '../constants'

const VIEWS = [
  { value: 'duties', label: 'Tugas guru' },
  { value: 'types', label: 'Jenis tugas' },
]

// Tugas guru hanya diubah pengguna sekolah; jenis tugas juga boleh oleh pengguna platform.
const { can: canDuty, canWrite } = useAdminAccess(MENU_DUTIES, { schoolOnly: true })
const { can: canType } = useAdminAccess(MENU_DUTIES)
const notify = useNotify()
const { confirmDelete } = useConfirm()

const { query, update } = useQueryState({
  school_id: { type: 'string' },
  semester: { type: 'string' },
  view: { type: 'string', options: VIEWS.map((v) => v.value), default: 'duties' },
  teacher_id: { type: 'string' },
})
const school = useSchoolContext({ query, update })
const semester = useWorkingSemester({ query, update, school })
const teachers = useTeacherOptions(school.scopeId, school.ready)
const view = computed(() => query.value.view)
const scope = () => ({ schoolId: school.scopeId.value, semesterId: semester.id.value })

// ---- Jenis tugas ----
const types = ref([])
const typesLoading = ref(false)
async function loadTypes() {
  if (!school.ready.value) return
  typesLoading.value = true
  try {
    types.value = await api.listDutyTypes(scope())
  } catch (error) {
    notify.error(error)
  } finally {
    typesLoading.value = false
  }
}
watch(() => [school.ready.value, school.scopeId.value], loadTypes, { immediate: true })

const typeForm = ref({ visible: false, item: null })
async function saveType(values) {
  const { item } = typeForm.value
  if (item) await api.updateDutyType(item.id, values, scope())
  else await api.createDutyType(values, scope())
  notify.success(item ? 'Jenis tugas diperbarui' : 'Jenis tugas ditambahkan')
  await loadTypes()
}

// ---- Tugas guru ----
const duties = ref([])
const loading = ref(false)
const loadError = ref(null)
let seq = 0
async function loadDuties() {
  const current = ++seq
  if (!semester.ready.value) {
    duties.value = []
    return
  }
  loading.value = true
  loadError.value = null
  try {
    const list = await api.listDuties({ ...scope(), teacherId: query.value.teacher_id })
    if (current === seq) duties.value = list
  } catch (error) {
    if (current === seq) loadError.value = error
  } finally {
    if (current === seq) loading.value = false
  }
}
watch(
  () => [semester.ready.value, semester.id.value, school.scopeId.value, query.value.teacher_id],
  loadDuties,
  { immediate: true },
)

const dutyForm = ref({ visible: false, item: null })
async function saveDuty(values) {
  const { item } = dutyForm.value
  if (item) await api.updateDuty(item.id, values, scope())
  else await api.createDuty(values, scope())
  notify.success(item ? 'Tugas tambahan diperbarui' : 'Tugas tambahan ditambahkan')
  await loadDuties()
}

/** Error IN_USE (jenis sudah dipakai) tampil sebagai toast dengan pesan backend. */
async function remove(label, action, reload) {
  if (!(await confirmDelete(label))) return
  try {
    await action()
    notify.success('Data dihapus')
    await reload()
  } catch (error) {
    notify.error(error)
  }
}
const removeType = (item) =>
  remove(`jenis tugas ${item.name}`, () => api.deleteDutyType(item.id, scope()), loadTypes)
const removeDuty = (item) =>
  remove(`${item.name} (${item.teacher.name})`, () => api.deleteDuty(item.id, scope()), loadDuties)
</script>

<template>
  <div class="page">
    <PageHeader
      title="Tugas Tambahan"
      description="Tugas di luar mengajar yang dihitung setara JP dalam beban guru"
    >
      <template v-if="school.ready.value" #actions>
        <Button
          v-if="view === 'types' && canType.create"
          label="Tambah jenis"
          icon="pi pi-plus"
          :disabled="!canWrite"
          data-testid="duty-type-add"
          @click="typeForm = { visible: true, item: null }"
        />
        <Button
          v-if="view === 'duties' && canDuty.create"
          label="Tambah tugas"
          icon="pi pi-plus"
          :disabled="!canWrite || !semester.id.value"
          data-testid="duty-add"
          @click="dutyForm = { visible: true, item: null }"
        />
      </template>
    </PageHeader>

    <SchoolContextBar :context="school" />

    <template v-if="school.ready.value">
      <SemesterSwitcher v-if="view === 'duties'" :semester="semester" :inactive-locked="false" />
      <Card>
        <template #content>
          <div class="form-stack">
            <div class="toolbar">
              <SelectButton
                :model-value="view"
                :options="VIEWS"
                option-label="label"
                option-value="value"
                :allow-empty="false"
                aria-label="Tampilan"
                @update:model-value="(value) => update({ view: value })"
              />
              <Select
                v-if="view === 'duties'"
                class="toolbar__filter--wide"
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
            </div>

            <DataTable
              v-if="view === 'types'"
              :value="types"
              :loading="typesLoading"
              data-key="id"
              striped-rows
              scrollable
            >
              <template #empty>
                <EmptyState
                  icon="pi pi-id-card"
                  title="Belum ada jenis tugas"
                  description="Misalnya Wali Kelas, Kepala Laboratorium, atau Pembina OSIS."
                />
              </template>
              <Column header="Nama" field="name" />
              <Column header="Setara JP">
                <template #body="{ data }">{{
                  formatNumber(data.defaultEquivalentHours)
                }}</template>
              </Column>
              <Column header="Status">
                <template #body="{ data }"><StatusTag :active="data.isActive" /></template>
              </Column>
              <Column v-if="canType.update || canType.delete">
                <template #header><span class="visually-hidden">Aksi</span></template>
                <template #body="{ data }">
                  <div class="row-actions">
                    <Button
                      v-if="canType.update"
                      icon="pi pi-pencil"
                      severity="secondary"
                      text
                      rounded
                      :disabled="!canWrite"
                      :aria-label="`Ubah ${data.name}`"
                      @click="typeForm = { visible: true, item: data }"
                    />
                    <Button
                      v-if="canType.delete"
                      icon="pi pi-trash"
                      severity="danger"
                      text
                      rounded
                      :disabled="!canWrite"
                      :aria-label="`Hapus ${data.name}`"
                      @click="removeType(data)"
                    />
                  </div>
                </template>
              </Column>
            </DataTable>

            <EmptyState
              v-else-if="!semester.calendar.loading.value && !semester.id.value"
              icon="pi pi-calendar"
              title="Belum ada semester aktif"
              description="Aktifkan atau pilih semester terlebih dahulu."
            />
            <EmptyState
              v-else-if="loadError"
              icon="pi pi-exclamation-circle"
              title="Tugas tambahan tidak dapat dimuat"
              :description="loadError.message"
            >
              <Button label="Coba lagi" icon="pi pi-refresh" @click="loadDuties" />
            </EmptyState>
            <DataTable
              v-else
              :value="duties"
              :loading="loading"
              data-key="id"
              :rows="25"
              :paginator="duties.length > 25"
              striped-rows
              scrollable
            >
              <template #empty>
                <EmptyState
                  icon="pi pi-id-card"
                  :title="
                    query.teacher_id
                      ? 'Guru ini tidak punya tugas tambahan'
                      : 'Belum ada tugas tambahan'
                  "
                />
              </template>
              <Column header="Guru">
                <template #body="{ data }">
                  {{ data.teacher.name }}
                  <div class="text-muted">{{ data.teacher.username }}</div>
                </template>
              </Column>
              <Column header="Tugas">
                <template #body="{ data }">
                  {{ data.name }}
                  <div v-if="data.notes" class="text-muted">{{ data.notes }}</div>
                </template>
              </Column>
              <Column header="Setara JP">
                <template #body="{ data }">{{ formatNumber(data.equivalentHours) }}</template>
              </Column>
              <Column v-if="canDuty.update || canDuty.delete">
                <template #header><span class="visually-hidden">Aksi</span></template>
                <template #body="{ data }">
                  <div class="row-actions">
                    <Button
                      v-if="canDuty.update"
                      icon="pi pi-pencil"
                      severity="secondary"
                      text
                      rounded
                      :disabled="!canWrite"
                      :aria-label="`Ubah ${data.name} ${data.teacher.name}`"
                      @click="dutyForm = { visible: true, item: data }"
                    />
                    <Button
                      v-if="canDuty.delete"
                      icon="pi pi-trash"
                      severity="danger"
                      text
                      rounded
                      :disabled="!canWrite"
                      :aria-label="`Hapus ${data.name} ${data.teacher.name}`"
                      @click="removeDuty(data)"
                    />
                  </div>
                </template>
              </Column>
            </DataTable>
          </div>
        </template>
      </Card>
    </template>

    <DutyTypeDialog
      v-model:visible="typeForm.visible"
      :duty-type="typeForm.item"
      :submit="saveType"
    />
    <DutyDialog
      v-model:visible="dutyForm.visible"
      :duty="dutyForm.item"
      :teacher-options="teachers.teachers.value"
      :duty-types="types"
      :submit="saveDuty"
    />
  </div>
</template>
