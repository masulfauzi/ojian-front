<script setup>
import { computed, ref, useId, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import Textarea from 'primevue/textarea'
import { useNotify } from '@/shared/composables/useNotify'
import { LEARNING_DOC_SELF_REVIEW } from '@/shared/api/errorCodes'
import { fileSize, formatDateTime } from '@/shared/utils/format'
import { useAuthStore } from '@/modules/auth'
import * as api from '../api/learningdoc.api'
import { useLoader } from '@/shared/composables/useLoader'
import { APPROVED, MAX_NOTE, SUBMITTED } from '../constants'
import { previewKind, startDownload } from '../utils/files'
import { isOwn, targetLabel } from '../utils/obligations'
import DocStatusTag from './DocStatusTag.vue'
import FilePreview from './FilePreview.vue'
import HistoryList from './HistoryList.vue'

/** Detail pengumpulan untuk peninjau: pratinjau berkas, terima, minta revisi, buka ulang. */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  submissionId: { type: String, default: null },
  schoolId: { type: String, default: null },
  /** Hak ubah menu verifikasi. */
  canReview: { type: Boolean, default: false },
  canWrite: { type: Boolean, default: true },
})
const emit = defineEmits(['changed'])

const auth = useAuthStore()
const notify = useNotify()
const scope = () => ({ schoolId: props.schoolId })
const {
  data: doc,
  loading,
  error,
  load,
} = useLoader(() => api.getSubmission(props.submissionId, scope()))

const selectedId = ref(null)
const selected = computed(() => doc.value?.files.find((f) => f.id === selectedId.value) ?? null)
const note = ref('')
const noteError = ref('')
const noteId = useId()
const ownId = useId()
// Backend menolak dengan LEARNING_DOC_SELF_REVIEW.
const rejectedAsOwn = ref(false)
// approve | revision | reopen | null
const busy = ref(null)

watch(
  [visible, () => props.submissionId],
  async ([open]) => {
    if (!open || !props.submissionId) return
    selectedId.value = null
    note.value = ''
    noteError.value = ''
    rejectedAsOwn.value = false
    await load()
    const list = doc.value?.files ?? []
    selectedId.value = (list.find((f) => previewKind(f.mimeType)) ?? list[0])?.id ?? null
  },
  { immediate: true },
)
watch(note, () => (noteError.value = ''))

const actionable = computed(
  () => props.canReview && [SUBMITTED, APPROVED].includes(doc.value?.status),
)
// Pemilik perangkat tidak boleh memverifikasi miliknya sendiri, di role apa pun.
const own = computed(
  () => rejectedAsOwn.value || Boolean(doc.value && isOwn(doc.value, auth.user?.id)),
)
const locked = computed(() => !props.canWrite || own.value || Boolean(busy.value))
const describedBy = computed(() => (own.value ? ownId : undefined))

const DONE = {
  approve: 'Perangkat diterima',
  revision: 'Permintaan revisi dikirim ke guru',
  reopen: 'Perangkat dibuka ulang untuk direvisi',
}
async function review(action) {
  const text = note.value.trim()
  if (action !== 'approve' && !text) {
    noteError.value = 'Catatan wajib diisi agar guru tahu yang harus diperbaiki.'
    return
  }
  busy.value = action
  try {
    doc.value = await api.reviewDoc(props.submissionId, action, text)
    note.value = ''
    notify.success(DONE[action])
    emit('changed')
  } catch (cause) {
    if (cause.fieldErrors?.note) {
      noteError.value = cause.fieldErrors.note
      return
    }
    if (cause.code === LEARNING_DOC_SELF_REVIEW) rejectedAsOwn.value = true
    notify.error(cause)
    // Status sudah berubah (mis. diproses peninjau lain).
    if (cause.status === 409) {
      await load({ keep: true })
      emit('changed')
    }
  } finally {
    busy.value = null
  }
}

const loadUrl = (file) => api.getFileUrl(props.submissionId, file.id, scope())
async function download(file) {
  try {
    startDownload(await loadUrl(file))
  } catch (cause) {
    notify.error(cause)
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="doc ? doc.docType.name : 'Verifikasi perangkat'"
    :style="{ width: 'min(72rem, calc(100vw - 1rem))' }"
    :closable="!busy"
    :close-on-escape="!busy"
    modal
  >
    <div v-if="loading && !doc" class="center-block"><ProgressSpinner style="width: 3rem" /></div>
    <Message v-else-if="error && !doc" severity="error" :closable="false">
      {{ error.message }}
      <Button label="Coba lagi" size="small" text @click="load()" />
    </Message>
    <div v-else-if="doc" class="doc-review">
      <div class="form-stack">
        <p v-if="!doc.files.length" class="text-muted">Tidak ada berkas.</p>
        <ul v-else class="doc-files" data-testid="review-files">
          <li
            v-for="file in doc.files"
            :key="file.id"
            :class="{ 'is-selected': file === selected }"
          >
            <button
              type="button"
              class="doc-files__name"
              :aria-pressed="file === selected"
              @click="selectedId = file.id"
            >
              <i
                :class="previewKind(file.mimeType) ? 'pi pi-eye' : 'pi pi-file'"
                aria-hidden="true"
              />
              <span>{{ file.name }}</span>
              <span class="text-muted">{{ fileSize(file.size) }}</span>
            </button>
            <Button
              icon="pi pi-download"
              severity="secondary"
              text
              rounded
              :aria-label="`Unduh ${file.name}`"
              @click="download(file)"
            />
          </li>
        </ul>
        <FilePreview v-if="selected" :file="selected" :load-url="loadUrl" @download="download" />
      </div>

      <div class="form-stack">
        <div>
          <p class="doc-target">{{ doc.teacher.name }}</p>
          <p class="doc-target">{{ targetLabel(doc) }}</p>
          <DocStatusTag :status="doc.status" :file-count="doc.files.length" />
        </div>
        <p v-if="doc.submittedAt" class="text-muted">
          Diajukan {{ formatDateTime(doc.submittedAt) }}, versi {{ doc.version }}
        </p>
        <Message v-if="doc.reviewNote" severity="secondary" :closable="false">
          <strong>Catatan terakhir:</strong> <span class="doc-note">{{ doc.reviewNote }}</span>
        </Message>

        <template v-if="actionable">
          <Message
            v-if="own"
            :id="ownId"
            severity="info"
            :closable="false"
            data-testid="review-own"
          >
            Ini perangkat Anda sendiri. Verifikasi harus dilakukan peninjau lain, yaitu Kepala
            Sekolah, Wakasek Kurikulum, atau admin sekolah.
          </Message>
          <div v-else class="form-field">
            <label :for="noteId" class="form-field__label">
              {{ doc.status === APPROVED ? 'Alasan dibuka ulang' : 'Catatan untuk guru' }}
            </label>
            <Textarea
              :id="noteId"
              v-model="note"
              rows="3"
              :maxlength="MAX_NOTE"
              :invalid="Boolean(noteError)"
              :disabled="locked"
              auto-resize
              fluid
            />
            <small v-if="noteError" class="form-field__error" role="alert">{{ noteError }}</small>
            <small v-else-if="doc.status === SUBMITTED" class="form-field__hint"
              >Wajib diisi bila meminta revisi.</small
            >
          </div>
          <div class="doc-actions">
            <template v-if="doc.status === SUBMITTED">
              <Button
                label="Minta revisi"
                icon="pi pi-undo"
                severity="warn"
                outlined
                :loading="busy === 'revision'"
                :disabled="locked"
                :aria-describedby="describedBy"
                data-testid="review-revision"
                @click="review('revision')"
              />
              <Button
                label="Terima"
                icon="pi pi-check"
                :loading="busy === 'approve'"
                :disabled="locked"
                :aria-describedby="describedBy"
                data-testid="review-approve"
                @click="review('approve')"
              />
            </template>
            <Button
              v-else
              label="Buka ulang"
              icon="pi pi-lock-open"
              severity="warn"
              outlined
              :loading="busy === 'reopen'"
              :disabled="locked"
              :aria-describedby="describedBy"
              data-testid="review-reopen"
              @click="review('reopen')"
            />
          </div>
        </template>
        <HistoryList :items="doc.history" />
      </div>
    </div>
  </Dialog>
</template>
