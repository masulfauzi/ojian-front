<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { useNotify } from '@/shared/composables/useNotify'
import { downloadBlob } from '@/shared/utils/download'
import { IMPORT_MAX_BYTES } from '../constants'

/**
 * Impor Excel: unduh template → pilih berkas → pratinjau per baris → simpan. Pratinjau tetap
 * boleh saat produk tidak aktif; hanya tombol simpan yang dinonaktifkan.
 */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  semesterLabel: { type: String, default: '' },
  canWrite: { type: Boolean, default: true },
  /** async () => { blob, filename } */
  loadTemplate: { type: Function, required: true },
  /** async (file) => laporan impor (tanpa menyimpan) */
  preview: { type: Function, required: true },
  /** async (file) => laporan impor */
  apply: { type: Function, required: true },
})
const emit = defineEmits(['applied'])

const notify = useNotify()
const file = ref(null)
const fileError = ref('')
const report = ref(null)
const onlyFailed = ref(false)
// template | preview | apply | null
const busy = ref(null)

function reset() {
  file.value = null
  fileError.value = ''
  report.value = null
  onlyFailed.value = false
}
watch(visible, (open) => open && reset())

function onFileChange(event) {
  const picked = event.target.files?.[0] ?? null
  fileError.value = ''
  if (picked && !/\.xlsx$/i.test(picked.name)) fileError.value = 'File harus berformat .xlsx'
  else if (picked && picked.size > IMPORT_MAX_BYTES) fileError.value = 'Ukuran file maksimal 5 MB'
  file.value = fileError.value ? null : picked
}

async function run(name, action) {
  busy.value = name
  try {
    await action()
  } catch (error) {
    notify.error(error)
  } finally {
    busy.value = null
  }
}

const getTemplate = () =>
  run('template', async () => {
    const { blob, filename } = await props.loadTemplate()
    downloadBlob(blob, filename)
  })
const runPreview = () =>
  run('preview', async () => {
    report.value = await props.preview(file.value)
    onlyFailed.value = report.value.failed > 0
  })
const runApply = () =>
  run('apply', async () => {
    report.value = await props.apply(file.value)
    onlyFailed.value = report.value.failed > 0
    notify.success(`${report.value.created} tugas mengajar disimpan`)
    emit('applied', report.value)
  })

const rows = computed(() =>
  (report.value?.rows ?? []).filter((row) => !onlyFailed.value || row.status === 'failed'),
)
const rowLabel = (row) =>
  row.status === 'failed' ? 'Gagal' : report.value.applied ? 'Tersimpan' : 'Siap disimpan'
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Impor pembagian tugas dari Excel"
    :style="{ width: 'min(56rem, calc(100vw - 2rem))' }"
    :closable="!busy"
    modal
  >
    <div v-if="!report" class="form-stack">
      <p>
        Tugas mengajar masuk ke semester <strong>{{ semesterLabel }}</strong
        >.
      </p>
      <ol class="import-steps">
        <li>
          Unduh template, lalu isi satu tugas per baris: guru (username/NIP), kelas, mapel, JP,
          peran (utama/tim), dan catatan. Lembar Referensi memuat daftar guru, kelas, dan mapel.
          <div>
            <Button
              label="Unduh template"
              icon="pi pi-download"
              severity="secondary"
              outlined
              size="small"
              :loading="busy === 'template'"
              @click="getTemplate"
            />
          </div>
        </li>
        <li>
          Pilih file .xlsx (maks 5 MB, 2000 baris).
          <div class="import-file">
            <input type="file" accept=".xlsx" aria-label="File Excel" @change="onFileChange" />
            <small v-if="fileError" class="form-field__error" role="alert">{{ fileError }}</small>
          </div>
        </li>
      </ol>
    </div>

    <div v-else class="form-stack">
      <div class="tag-list" data-testid="import-summary">
        <Tag :value="`${report.total} baris`" severity="secondary" />
        <Tag
          :value="`${report.created} ${report.applied ? 'tersimpan' : 'siap disimpan'}`"
          severity="success"
          icon="pi pi-check"
        />
        <Tag
          v-if="report.failed"
          :value="`${report.failed} gagal`"
          severity="danger"
          icon="pi pi-times"
        />
      </div>
      <Message v-if="!report.applied" severity="info" :closable="false">
        Ini baru pratinjau, belum ada yang disimpan.
        <template v-if="report.failed">
          Baris yang gagal akan dilewati. Perbaiki berkasnya dulu bila semua baris harus masuk.
        </template>
      </Message>
      <label v-if="report.failed" class="form-switch">
        <Checkbox v-model="onlyFailed" binary /> Hanya baris yang gagal
      </label>
      <DataTable :value="rows" data-key="row" scrollable scroll-height="22rem" size="small">
        <Column field="row" header="Baris" />
        <Column header="Guru">
          <template #body="{ data }">{{ data.teacher || '-' }}</template>
        </Column>
        <Column header="Kelas">
          <template #body="{ data }">{{ data.class || '-' }}</template>
        </Column>
        <Column header="Mapel">
          <template #body="{ data }">{{ data.subject || '-' }}</template>
        </Column>
        <Column header="Hasil">
          <template #body="{ data }">
            <Tag
              :value="rowLabel(data)"
              :severity="data.status === 'failed' ? 'danger' : 'success'"
            />
            <div v-if="data.message" class="import-message">{{ data.message }}</div>
          </template>
        </Column>
      </DataTable>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <template v-if="!report">
          <Button
            label="Batal"
            severity="secondary"
            outlined
            :disabled="Boolean(busy)"
            @click="visible = false"
          />
          <Button
            label="Periksa berkas"
            icon="pi pi-search"
            :loading="busy === 'preview'"
            :disabled="!file || Boolean(busy)"
            data-testid="import-preview"
            @click="runPreview"
          />
        </template>
        <template v-else>
          <Button
            label="Pilih file lain"
            severity="secondary"
            text
            :disabled="Boolean(busy)"
            @click="reset"
          />
          <Button
            v-if="!report.applied"
            :label="`Simpan ${report.created} baris`"
            icon="pi pi-check"
            :loading="busy === 'apply'"
            :disabled="!canWrite || !report.created || Boolean(busy)"
            data-testid="import-apply"
            @click="runApply"
          />
          <Button v-else label="Selesai" icon="pi pi-check" @click="visible = false" />
        </template>
      </div>
    </template>
  </Dialog>
</template>
