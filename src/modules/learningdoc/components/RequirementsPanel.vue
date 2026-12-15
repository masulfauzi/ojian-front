<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import DatePicker from 'primevue/datepicker'
import Tag from 'primevue/tag'
import ToggleSwitch from 'primevue/toggleswitch'
import { useNotify } from '@/shared/composables/useNotify'
import { fromISODate, toISODate } from '@/shared/utils/date'
import { formatDate } from '@/shared/utils/format'

/** Batas waktu dan pengecualian jenis perangkat pada satu semester. */
const props = defineProps({
  /** Pengaturan tersimpan: [{ docType, isRequired, isActive, dueDate }] */
  items: { type: Array, required: true },
  /** Id jenis nonaktif: tidak diminta di semester mana pun, tidak bisa diatur di sini. */
  inactiveIds: { type: Array, default: () => [] },
  /** Hak ubah menu. */
  editable: { type: Boolean, default: false },
  canWrite: { type: Boolean, default: true },
  /** async ([{ docTypeId, dueDate, isActive }]) */
  save: { type: Function, required: true },
})
const dirty = defineModel('dirty', { type: Boolean, default: false })

const notify = useNotify()
// { [docTypeId]: { isActive, dueDate } }
const draft = ref({})
function reset() {
  draft.value = Object.fromEntries(
    props.items.map((i) => [i.docType.id, { isActive: i.isActive, dueDate: i.dueDate }]),
  )
}
watch(() => props.items, reset, { immediate: true })

const rows = computed(() =>
  props.items
    .filter((i) => !props.inactiveIds.includes(i.docType.id) && draft.value[i.docType.id])
    .map((i) => ({ ...i, id: i.docType.id, draft: draft.value[i.docType.id] })),
)
const changes = computed(() =>
  rows.value
    .filter((r) => r.draft.isActive !== r.isActive || r.draft.dueDate !== r.dueDate)
    .map((r) => ({ docTypeId: r.id, ...r.draft })),
)
watch(changes, (list) => (dirty.value = list.length > 0), { immediate: true })

const saving = ref(false)
const locked = computed(() => !props.editable || !props.canWrite || saving.value)
async function submit() {
  saving.value = true
  try {
    await props.save(changes.value)
    notify.success('Pengaturan semester disimpan')
  } catch (error) {
    notify.error(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="form-stack">
    <p class="text-muted">
      Jenis yang tidak diminta tidak muncul di Perangkat Saya dan rekap semester ini.
    </p>
    <DataTable :value="rows" data-key="id" striped-rows scrollable>
      <template #empty>Belum ada jenis perangkat yang aktif.</template>
      <Column header="Jenis perangkat">
        <template #body="{ data }">
          {{ data.docType.name }}
          <div class="text-muted">{{ data.isRequired ? 'Wajib' : 'Opsional' }}</div>
        </template>
      </Column>
      <Column header="Semester ini">
        <template #body="{ data }">
          <Tag
            v-if="!editable"
            :value="data.isActive ? 'Diminta' : 'Tidak diminta'"
            :severity="data.isActive ? 'info' : 'secondary'"
          />
          <label v-else class="form-switch">
            <ToggleSwitch
              v-model="data.draft.isActive"
              :disabled="locked"
              :aria-label="`${data.docType.name} diminta semester ini`"
              :data-testid="`requirement-active-${data.docType.code}`"
            />
            {{ data.draft.isActive ? 'Diminta' : 'Tidak diminta' }}
          </label>
        </template>
      </Column>
      <Column header="Batas waktu">
        <template #body="{ data }">
          <DatePicker
            v-if="editable"
            class="doc-due"
            :model-value="fromISODate(data.draft.dueDate)"
            :disabled="locked || !data.draft.isActive"
            :aria-label="`Batas waktu ${data.docType.name}`"
            placeholder="Tanpa batas"
            date-format="dd/mm/yy"
            show-icon
            icon-display="input"
            show-button-bar
            @update:model-value="(date) => (data.draft.dueDate = toISODate(date))"
          />
          <template v-else>{{ data.dueDate ? formatDate(data.dueDate) : 'Tanpa batas' }}</template>
        </template>
      </Column>
    </DataTable>
    <div v-if="editable" class="dialog-footer">
      <Tag
        v-if="changes.length"
        severity="warn"
        icon="pi pi-pencil"
        :value="`${changes.length} perubahan belum disimpan`"
      />
      <Button
        label="Batalkan"
        severity="secondary"
        text
        :disabled="!changes.length || saving"
        @click="reset"
      />
      <Button
        label="Simpan"
        icon="pi pi-check"
        :loading="saving"
        :disabled="locked || !changes.length"
        data-testid="requirements-save"
        @click="submit"
      />
    </div>
  </div>
</template>
