<script setup>
import { computed, ref, useId, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import Textarea from 'primevue/textarea'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useNotify } from '@/shared/composables/useNotify'
import { fileSize, formatDate } from '@/shared/utils/format'
import * as api from '../api/learningdoc.api'
import { useLoader } from '@/shared/composables/useLoader'
import { FILE_ACCEPT, MAX_FILE_MB, MAX_FILES, MAX_NOTE, REVISION, SUBMITTED } from '../constants'
import { checkFiles, startDownload } from '../utils/files'
import { isEditable, targetLabel } from '../utils/obligations'
import DocStatusTag from './DocStatusTag.vue'
import HistoryList from './HistoryList.vue'

/** Satu kewajiban guru: unggah dan hapus berkas, ajukan, catatan revisi, riwayat. */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  obligation: { type: Object, default: null },
  semesterId: { type: String, default: null },
  /** Hak menu: create = unggah, delete = hapus berkas, update = ajukan. */
  can: { type: Object, required: true },
  canWrite: { type: Boolean, default: true },
})
const emit = defineEmits(['changed'])

const notify = useNotify()
const { confirmDelete } = useConfirm()

const submissionId = ref(null)
const {
  data: detail,
  loading,
  error,
  load,
  clear,
} = useLoader(() => api.getMySubmission(submissionId.value))
const status = computed(() => detail.value?.status ?? props.obligation?.status)
const files = computed(() => detail.value?.files ?? [])
const editable = computed(() => props.canWrite && isEditable(status.value) && !error.value)

const note = ref('')
const noteId = useId()
// Berkas yang ditolak atau gagal: [{ name, message }]
const failures = ref([])
// { name, index, total } selama mengunggah
const uploading = ref(null)
// remove:<id> | submit | null
const busy = ref(null)
const locked = computed(() => Boolean(uploading.value || busy.value))

watch(visible, (open) => {
  if (!open) return
  note.value = ''
  failures.value = []
  clear()
  submissionId.value = props.obligation?.submissionId ?? null
  if (submissionId.value) load()
})

// Unggahan pertama tersimpan walau jawabannya tidak sampai: pengumpulannya baru terlihat di daftar.
watch(
  () => props.obligation?.submissionId,
  (id) => {
    if (!visible.value || !id || submissionId.value) return
    submissionId.value = id
    load()
  },
)

function apply(result) {
  clear()
  submissionId.value = result.id
  detail.value = result
}
/** Ditolak karena keadaan di server berbeda (mis. sudah diajukan dari perangkat lain). */
async function refresh() {
  if (submissionId.value) await load({ keep: true })
  emit('changed')
}

const input = ref(null)
async function onPick(event) {
  const picked = [...(event.target.files ?? [])]
  // Berkas yang sama boleh dipilih lagi setelah gagal.
  event.target.value = ''
  if (!picked.length) return
  const { accepted, rejected } = checkFiles(picked, files.value.length)
  failures.value = rejected
  let done = 0
  for (const [index, file] of accepted.entries()) {
    uploading.value = { name: file.name, index: index + 1, total: accepted.length }
    try {
      apply(await api.uploadFile(props.obligation, file, { semesterId: props.semesterId }))
      done += 1
    } catch (cause) {
      failures.value = [...failures.value, { name: file.name, message: cause.message }]
      // 413/415 hanya soal berkas itu; selain itu berkas berikutnya juga akan gagal.
      if (cause.status === 413 || cause.status === 415) continue
      failures.value = [
        ...failures.value,
        ...accepted.slice(index + 1).map(({ name }) => ({ name, message: 'Belum diunggah.' })),
      ]
      uploading.value = null
      await refresh()
      return
    }
  }
  uploading.value = null
  if (done) {
    notify.success(`${done} berkas diunggah`)
    emit('changed')
  }
}

async function run(name, action, message) {
  busy.value = name
  try {
    apply(await action())
    notify.success(message)
    emit('changed')
    return true
  } catch (cause) {
    notify.error(cause)
    await refresh()
    return false
  } finally {
    busy.value = null
  }
}
async function remove(file) {
  if (!(await confirmDelete(`berkas ${file.name}`))) return
  await run(
    `remove:${file.id}`,
    () => api.removeFile(submissionId.value, file.id),
    'Berkas dihapus',
  )
}
async function submit() {
  const ok = await run(
    'submit',
    () => api.submitDoc(submissionId.value, note.value.trim()),
    'Perangkat diajukan untuk diverifikasi',
  )
  if (ok) visible.value = false
}
async function download(file) {
  try {
    startDownload(await api.getFileUrl(submissionId.value, file.id))
  } catch (cause) {
    notify.error(cause)
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="obligation?.docType.name"
    :style="{ width: 'min(38rem, calc(100vw - 1rem))' }"
    :closable="!locked"
    :close-on-escape="!locked"
    modal
  >
    <div v-if="obligation" class="form-stack">
      <div>
        <p class="doc-target">{{ targetLabel(obligation) }}</p>
        <div class="tag-list">
          <DocStatusTag :status="status" :file-count="files.length" />
          <span v-if="obligation.dueDate" class="text-muted"
            >Batas {{ formatDate(obligation.dueDate) }}</span
          >
        </div>
      </div>

      <div v-if="loading && !detail" class="center-block">
        <ProgressSpinner style="width: 2.5rem" />
      </div>
      <Message v-else-if="error" severity="error" :closable="false">
        {{ error.message }}
        <Button label="Coba lagi" size="small" text @click="load()" />
      </Message>
      <template v-else>
        <Message
          v-if="detail?.reviewNote"
          :severity="status === REVISION ? 'warn' : 'secondary'"
          :closable="false"
          data-testid="doc-review-note"
        >
          <strong>{{ `Catatan ${detail.reviewer || 'peninjau'}: ` }}</strong>
          <span class="doc-note">{{ detail.reviewNote }}</span>
        </Message>
        <Message v-if="status === SUBMITTED" severity="info" :closable="false">
          Sedang diverifikasi. Berkas tidak bisa diubah sampai ada hasilnya.
        </Message>

        <section class="form-stack">
          <h3 class="form-section-title">Berkas ({{ files.length }}/{{ MAX_FILES }})</h3>
          <p v-if="!files.length" class="text-muted">Belum ada berkas.</p>
          <ul v-else class="doc-files" data-testid="doc-files">
            <li v-for="file in files" :key="file.id">
              <button type="button" class="doc-files__name" @click="download(file)">
                <i class="pi pi-download" aria-hidden="true" />
                <span>{{ file.name }}</span>
                <span class="text-muted">{{ fileSize(file.size) }}</span>
              </button>
              <Button
                v-if="can.delete && isEditable(status)"
                icon="pi pi-trash"
                severity="danger"
                text
                rounded
                :loading="busy === `remove:${file.id}`"
                :disabled="!editable || locked"
                :aria-label="`Hapus ${file.name}`"
                @click="remove(file)"
              />
            </li>
          </ul>
          <template v-if="can.create && isEditable(status)">
            <input
              ref="input"
              type="file"
              class="visually-hidden"
              multiple
              tabindex="-1"
              aria-label="Pilih berkas"
              :accept="FILE_ACCEPT"
              :disabled="!editable || locked"
              @change="onPick"
            />
            <Button
              label="Pilih berkas"
              icon="pi pi-upload"
              severity="secondary"
              outlined
              :loading="Boolean(uploading)"
              :disabled="!editable || locked || files.length >= MAX_FILES"
              data-testid="doc-upload"
              @click="input.click()"
            />
            <small v-if="uploading" class="text-muted" role="status">
              Mengunggah {{ uploading.index }} dari {{ uploading.total }}: {{ uploading.name }}
            </small>
            <small v-else class="text-muted">
              PDF, Word, Excel, PowerPoint (docx, xlsx, pptx), atau gambar. Maksimal
              {{ MAX_FILE_MB }} MB per berkas, {{ MAX_FILES }} berkas.
            </small>
          </template>
          <Message
            v-if="failures.length"
            severity="error"
            :closable="false"
            data-testid="doc-upload-errors"
          >
            <div v-for="(item, index) in failures" :key="index">
              <strong>{{ item.name }}</strong
              >: {{ item.message }}
            </div>
          </Message>
        </section>

        <div v-if="can.update && isEditable(status) && files.length" class="form-field">
          <label :for="noteId" class="form-field__label">Catatan untuk peninjau (opsional)</label>
          <Textarea
            :id="noteId"
            v-model="note"
            rows="2"
            :maxlength="MAX_NOTE"
            :disabled="!editable || locked"
            auto-resize
            fluid
          />
        </div>
        <HistoryList v-if="detail?.history.length" :items="detail.history" />
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <Button
          label="Tutup"
          severity="secondary"
          outlined
          :disabled="locked"
          @click="visible = false"
        />
        <Button
          v-if="can.update && isEditable(status)"
          :label="status === REVISION ? 'Ajukan ulang' : 'Ajukan'"
          icon="pi pi-send"
          :loading="busy === 'submit'"
          :disabled="!editable || locked || !files.length"
          data-testid="doc-submit"
          @click="submit"
        />
      </div>
    </template>
  </Dialog>
</template>
