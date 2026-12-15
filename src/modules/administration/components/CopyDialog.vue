<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Tag from 'primevue/tag'
import { useNotify } from '@/shared/composables/useNotify'
import { formatNumber } from '@/shared/utils/format'
import { SKIP_REASONS } from '../constants'

/** Salin tugas mengajar dan tugas tambahan dari semester lain: pratinjau, lalu konfirmasi. */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  targetLabel: { type: String, default: '' },
  /** Semester selain semester tujuan [{ value, label }]. */
  sourceOptions: { type: Array, default: () => [] },
  canWrite: { type: Boolean, default: true },
  /** async ({ sourceSemesterId, includeDuties }) => laporan */
  preview: { type: Function, required: true },
  apply: { type: Function, required: true },
})
const emit = defineEmits(['applied'])

const notify = useNotify()
const source = ref(null)
const includeDuties = ref(true)
const report = ref(null)
// preview | apply | null
const busy = ref(null)
const show = ref('skipped')

watch(visible, (open) => {
  if (!open) return
  source.value = props.sourceOptions[0]?.value ?? null
  includeDuties.value = true
  report.value = null
})
// Pilihan berubah: pratinjau lama tidak berlaku lagi.
watch([source, includeDuties], () => (report.value = null))

async function run(name) {
  busy.value = name
  try {
    const values = { sourceSemesterId: source.value, includeDuties: includeDuties.value }
    report.value = await props[name](values)
    show.value = totals.value.skipped ? 'skipped' : 'copied'
    if (name === 'apply') {
      notify.success(`${totals.value.copied} tugas disalin`)
      emit('applied', report.value)
    }
  } catch (error) {
    notify.error(error)
  } finally {
    busy.value = null
  }
}

const totals = computed(() => {
  const { assignments, duties } = report.value ?? {}
  return {
    copied: (assignments?.copied ?? 0) + (duties?.copied ?? 0),
    skipped: (assignments?.skipped ?? 0) + (duties?.skipped ?? 0),
  }
})
const showOptions = computed(() => [
  { value: 'skipped', label: `Dilewati (${totals.value.skipped})` },
  {
    value: 'copied',
    label: `${report.value?.applied ? 'Disalin' : 'Akan disalin'} (${totals.value.copied})`,
  },
])
const rows = computed(() =>
  [...(report.value?.assignments.items ?? []), ...(report.value?.duties.items ?? [])]
    .filter((item) => item.status === show.value)
    .map((item, index) => ({ ...item, key: index })),
)
const classLabel = (item) =>
  item.targetClass && item.targetClass !== item.sourceClass
    ? `${item.sourceClass} → ${item.targetClass}`
    : item.sourceClass || '-'
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Salin dari semester lain"
    :style="{ width: 'min(56rem, calc(100vw - 2rem))' }"
    :closable="!busy"
    modal
  >
    <div class="form-stack">
      <p>
        Disalin ke semester <strong>{{ targetLabel }}</strong
        >. Yang sudah ada tidak ditimpa.
      </p>
      <Message v-if="!sourceOptions.length" severity="info" :closable="false">
        Belum ada semester lain yang bisa disalin.
      </Message>
      <template v-else>
        <div class="form-field">
          <label class="form-field__label" for="copy-source">Semester asal</label>
          <Select
            v-model="source"
            input-id="copy-source"
            :options="sourceOptions"
            option-label="label"
            option-value="value"
            :disabled="Boolean(busy) || report?.applied"
            fluid
          />
        </div>
        <label class="form-switch">
          <Checkbox v-model="includeDuties" binary :disabled="Boolean(busy) || report?.applied" />
          Sertakan tugas tambahan
        </label>
      </template>

      <template v-if="report">
        <div class="tag-list" data-testid="copy-summary">
          <Tag
            :value="`${report.assignments.copied} tugas mengajar ${report.applied ? 'disalin' : 'akan disalin'}`"
            severity="success"
            icon="pi pi-check"
          />
          <Tag
            v-if="includeDuties"
            :value="`${report.duties.copied} tugas tambahan ${report.applied ? 'disalin' : 'akan disalin'}`"
            severity="success"
            icon="pi pi-check"
          />
          <Tag
            v-if="totals.skipped"
            :value="`${totals.skipped} dilewati`"
            severity="warn"
            icon="pi pi-forward"
          />
        </div>
        <Message v-if="report.crossYear" severity="secondary" :closable="false">
          Tahun pelajaran berbeda: kelas dicocokkan berdasarkan nama.
        </Message>
        <Message
          v-if="report.unmappedClasses.length"
          severity="warn"
          :closable="false"
          data-testid="copy-unmapped"
        >
          Kelas tanpa pasangan di semester tujuan: {{ report.unmappedClasses.join(', ') }}. Buat
          kelas dengan nama yang sama bila tugasnya ingin ikut disalin.
        </Message>
        <SelectButton
          v-model="show"
          :options="showOptions"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          aria-label="Tampilkan"
        />
        <DataTable :value="rows" data-key="key" scrollable scroll-height="20rem" size="small">
          <template #empty>Tidak ada data.</template>
          <Column field="teacher" header="Guru" />
          <Column header="Tugas">
            <template #body="{ data }">{{ data.dutyName || data.subject }}</template>
          </Column>
          <Column header="Kelas">
            <template #body="{ data }">{{ classLabel(data) }}</template>
          </Column>
          <Column header="JP">
            <template #body="{ data }">{{
              formatNumber(data.dutyName ? data.equivalentHours : data.hours)
            }}</template>
          </Column>
          <Column v-if="show === 'skipped'" header="Alasan">
            <template #body="{ data }">
              <Tag :value="SKIP_REASONS[data.reason] ?? 'Dilewati'" severity="warn" />
              <div v-if="data.message" class="import-message">{{ data.message }}</div>
            </template>
          </Column>
        </DataTable>
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <Button
          v-if="!report?.applied"
          label="Batal"
          severity="secondary"
          outlined
          :disabled="Boolean(busy)"
          @click="visible = false"
        />
        <Button
          v-if="!report"
          label="Lihat pratinjau"
          icon="pi pi-search"
          :loading="busy === 'preview'"
          :disabled="!source || Boolean(busy)"
          data-testid="copy-preview"
          @click="run('preview')"
        />
        <Button
          v-else-if="!report.applied"
          :label="`Salin ${totals.copied} tugas`"
          icon="pi pi-copy"
          :loading="busy === 'apply'"
          :disabled="!canWrite || !totals.copied || Boolean(busy)"
          data-testid="copy-apply"
          @click="run('apply')"
        />
        <Button v-else label="Selesai" icon="pi pi-check" @click="visible = false" />
      </div>
    </template>
  </Dialog>
</template>
