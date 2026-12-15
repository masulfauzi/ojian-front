<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import Button from 'primevue/button'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import { previewKind } from '../utils/files'

/**
 * Pratinjau PDF dan gambar. URL bertanda tangan selalu `attachment`, sehingga PDF di iframe akan
 * terunduh, bukan tampil: isinya diambil dulu lalu ditampilkan dari memori.
 */
const props = defineProps({
  /** { id, name, mimeType } */
  file: { type: Object, required: true },
  /** async (file) => URL bertanda tangan */
  loadUrl: { type: Function, required: true },
})
defineEmits(['download'])

const src = ref('')
const loading = ref(false)
const problem = ref('')
let objectUrl = ''
let seq = 0

function release() {
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = ''
  src.value = ''
}

async function load() {
  const current = ++seq
  release()
  problem.value = ''
  loading.value = false
  const kind = previewKind(props.file.mimeType)
  if (!kind) {
    problem.value = 'Berkas Word, Excel, dan PowerPoint tidak bisa dipratinjau di sini.'
    return
  }
  if (kind === 'pdf' && navigator.pdfViewerEnabled === false) {
    problem.value = 'Browser ini tidak bisa menampilkan PDF di dalam halaman.'
    return
  }
  loading.value = true
  try {
    const url = await props.loadUrl(props.file)
    if (kind === 'image') {
      if (current === seq) src.value = url
      return
    }
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.blob()
    if (current !== seq) return
    objectUrl = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
    src.value = objectUrl
  } catch {
    if (current === seq) problem.value = 'Pratinjau tidak dapat dimuat.'
  } finally {
    if (current === seq) loading.value = false
  }
}

function imageFailed() {
  src.value = ''
  problem.value = 'Gambar tidak dapat dimuat.'
}

watch(() => props.file.id, load, { immediate: true })
onBeforeUnmount(() => {
  seq += 1
  release()
})
</script>

<template>
  <div class="file-preview" data-testid="file-preview">
    <ProgressSpinner v-if="loading" style="width: 2.5rem" />
    <div v-else-if="problem" class="form-stack">
      <Message severity="info" :closable="false">{{ problem }}</Message>
      <Button
        label="Unduh berkas"
        icon="pi pi-download"
        severity="secondary"
        outlined
        @click="$emit('download', file)"
      />
    </div>
    <img
      v-else-if="src && previewKind(file.mimeType) === 'image'"
      :src="src"
      :alt="file.name"
      @error="imageFailed"
    />
    <iframe v-else-if="src" :src="src" :title="`Pratinjau ${file.name}`" />
  </div>
</template>
