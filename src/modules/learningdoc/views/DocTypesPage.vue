<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusTag from '@/shared/components/StatusTag.vue'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useNotify } from '@/shared/composables/useNotify'
import { useQueryState } from '@/shared/composables/useQueryState'
import { SchoolContextBar, useSchoolContext } from '@/modules/academic'
import { useAdminAccess } from '@/modules/administration'
import { SemesterSwitcher, useWorkingSemester } from '@/modules/teaching'
import * as api from '../api/learningdoc.api'
import DocTypeDialog from '../components/DocTypeDialog.vue'
import PresetDialog from '../components/PresetDialog.vue'
import RequirementsPanel from '../components/RequirementsPanel.vue'
import { useLoader } from '@/shared/composables/useLoader'
import { MENU_TYPES, scopeLabel } from '../constants'

const VIEWS = [
  { value: 'types', label: 'Jenis perangkat' },
  { value: 'semester', label: 'Batas waktu semester' },
]

const { can, canWrite } = useAdminAccess(MENU_TYPES)
const notify = useNotify()
const { ask, confirmDelete } = useConfirm()

const { query, update } = useQueryState({
  school_id: { type: 'string' },
  semester: { type: 'string' },
  view: { type: 'string', options: VIEWS.map((v) => v.value), default: 'types' },
})
const school = useSchoolContext({ query, update })
const semester = useWorkingSemester({ query, update, school })
const scope = () => ({ schoolId: school.scopeId.value, semesterId: semester.id.value })

// ---- Jenis ----
const types = useLoader(() => api.listDocTypes(scope()))
const typeItems = computed(() => types.data.value ?? [])
watch(
  [school.ready, school.scopeId],
  ([ready]) => {
    if (ready) types.load()
    else types.clear()
  },
  { immediate: true },
)
const inactiveIds = computed(() => typeItems.value.filter((t) => !t.isActive).map((t) => t.id))
const nextOrder = computed(() =>
  Math.min(1000, Math.max(0, ...typeItems.value.map((t) => t.sortOrder)) + 10),
)

const form = ref({ visible: false, item: null })
const openForm = (item = null) => (form.value = { visible: true, item })
async function saveType(values) {
  const { item } = form.value
  if (item) await api.updateDocType(item.id, values, scope())
  else await api.createDocType(values, scope())
  notify.success(item ? 'Jenis perangkat diperbarui' : 'Jenis perangkat ditambahkan')
  await types.load({ keep: true })
}
async function remove(item) {
  if (!(await confirmDelete(`jenis perangkat ${item.name}`))) return
  try {
    await api.deleteDocType(item.id, scope())
    notify.success('Jenis perangkat dihapus')
  } catch (error) {
    notify.error(error)
  }
  await types.load({ keep: true })
}

const presetVisible = ref(false)
async function applyPreset(preset) {
  const result = await api.loadPreset(preset, scope())
  await types.load({ keep: true })
  return result
}

// ---- Batas waktu semester ----
const requirements = useLoader(() => api.listRequirements(scope()))
const dirty = ref(false)
watch(
  [semester.ready, semester.id, school.scopeId, () => query.value.view, types.data],
  ([ready, , , view]) => {
    if (ready && view === 'semester') requirements.load()
    else requirements.clear()
  },
  { immediate: true },
)
async function saveRequirements(items) {
  requirements.data.value = await api.saveRequirements(items, scope())
}

// ---- Perubahan belum disimpan ----
// Pemilih semester dan tampilan dikunci selama ada perubahan; navigasi lain harus dikonfirmasi.
const confirmLeave = () =>
  ask({
    header: 'Perubahan belum disimpan',
    message: 'Batas waktu yang diubah belum disimpan. Buang perubahan ini?',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Buang perubahan',
    danger: true,
  })
const editing = computed(() => query.value.view === 'semester' && dirty.value)
onBeforeRouteLeave(() => !editing.value || confirmLeave())
onBeforeRouteUpdate(() => !editing.value || confirmLeave())
function beforeUnload(event) {
  if (editing.value) event.preventDefault()
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>

<template>
  <div class="page">
    <PageHeader
      title="Jenis Perangkat"
      description="Perangkat pembelajaran yang dikumpulkan guru dan batas waktunya"
    >
      <template v-if="school.ready.value && can.create && query.view === 'types'" #actions>
        <Button
          label="Muat preset"
          icon="pi pi-download"
          severity="secondary"
          outlined
          :disabled="!canWrite"
          data-testid="preset-open"
          @click="presetVisible = true"
        />
        <Button
          label="Tambah"
          icon="pi pi-plus"
          :disabled="!canWrite"
          data-testid="doc-type-add"
          @click="openForm()"
        />
      </template>
    </PageHeader>
    <SchoolContextBar :context="school" />

    <Card v-if="school.ready.value">
      <template #content>
        <div class="form-stack">
          <div class="toolbar">
            <SelectButton
              :model-value="query.view"
              :options="VIEWS"
              option-label="label"
              option-value="value"
              :allow-empty="false"
              :disabled="editing"
              aria-label="Tampilan"
              @update:model-value="(value) => update({ view: value })"
            />
            <SemesterSwitcher
              v-if="query.view === 'semester'"
              :semester="semester"
              :inactive-locked="false"
              :disabled="editing"
            />
          </div>

          <template v-if="query.view === 'types'">
            <EmptyState
              v-if="types.error.value && !types.data.value"
              icon="pi pi-exclamation-circle"
              title="Jenis perangkat tidak dapat dimuat"
              :description="types.error.value.message"
            >
              <Button label="Coba lagi" icon="pi pi-refresh" @click="types.load()" />
            </EmptyState>
            <DataTable
              v-else
              :value="typeItems"
              :loading="types.loading.value"
              data-key="id"
              striped-rows
              scrollable
            >
              <template #empty>
                <EmptyState
                  icon="pi pi-list"
                  title="Belum ada jenis perangkat"
                  :description="
                    can.create
                      ? 'Muat preset Kurikulum Merdeka atau K13, atau tambahkan sendiri.'
                      : ''
                  "
                />
              </template>
              <Column header="Jenis perangkat">
                <template #body="{ data }">
                  {{ data.name }}
                  <div class="text-muted">{{ data.code }}</div>
                </template>
              </Column>
              <Column header="Satuan">
                <template #body="{ data }">{{ scopeLabel(data.scope) }}</template>
              </Column>
              <Column header="Kewajiban">
                <template #body="{ data }">
                  <Tag
                    :value="data.isRequired ? 'Wajib' : 'Opsional'"
                    :severity="data.isRequired ? 'info' : 'secondary'"
                  />
                </template>
              </Column>
              <Column header="Status">
                <template #body="{ data }"><StatusTag :active="data.isActive" /></template>
              </Column>
              <Column v-if="can.update || can.delete">
                <template #header><span class="visually-hidden">Aksi</span></template>
                <template #body="{ data }">
                  <div class="row-actions">
                    <Button
                      v-if="can.update"
                      icon="pi pi-pencil"
                      severity="secondary"
                      text
                      rounded
                      :disabled="!canWrite"
                      :aria-label="`Ubah ${data.name}`"
                      @click="openForm(data)"
                    />
                    <Button
                      v-if="can.delete"
                      icon="pi pi-trash"
                      severity="danger"
                      text
                      rounded
                      :disabled="!canWrite"
                      :aria-label="`Hapus ${data.name}`"
                      @click="remove(data)"
                    />
                  </div>
                </template>
              </Column>
            </DataTable>
          </template>

          <template v-else>
            <EmptyState
              v-if="!semester.calendar.loading.value && !semester.id.value"
              icon="pi pi-calendar"
              title="Belum ada semester aktif"
              description="Aktifkan atau pilih semester terlebih dahulu."
            />
            <EmptyState
              v-else-if="requirements.error.value"
              icon="pi pi-exclamation-circle"
              title="Batas waktu tidak dapat dimuat"
              :description="requirements.error.value.message"
            >
              <Button label="Coba lagi" icon="pi pi-refresh" @click="requirements.load()" />
            </EmptyState>
            <RequirementsPanel
              v-else-if="requirements.data.value"
              v-model:dirty="dirty"
              :items="requirements.data.value"
              :inactive-ids="inactiveIds"
              :editable="can.update"
              :can-write="canWrite"
              :save="saveRequirements"
            />
          </template>
        </div>
      </template>
    </Card>

    <DocTypeDialog
      v-model:visible="form.visible"
      :doc-type="form.item"
      :next-order="nextOrder"
      :submit="saveType"
    />
    <PresetDialog v-model:visible="presetVisible" :apply="applyPreset" />
  </div>
</template>
