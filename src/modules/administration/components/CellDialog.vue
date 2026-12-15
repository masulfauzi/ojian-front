<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import { roleLabel } from '../constants'
import { pairHours, remainingHours } from '../utils/matrix'
import PairStatusTag from './PairStatusTag.vue'

/**
 * Guru pada satu mapel-kelas. Matriks tidak membawa id penugasan, jadi daftarnya dimuat saat
 * dialog dibuka dan setiap kali `cell` diperbarui.
 */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** { classroom, subject, cell } dari matriks. */
  target: { type: Object, default: null },
  can: { type: Object, required: true },
  canWrite: { type: Boolean, default: true },
  /** async ({ classId, subjectId }) => penugasan[] */
  load: { type: Function, required: true },
})
defineEmits(['add', 'edit', 'remove'])

const items = ref([])
const loading = ref(false)
const error = ref(null)
let seq = 0

watch(
  () => [visible.value, props.target],
  async ([open, target]) => {
    if (!open || !target) return
    const current = ++seq
    loading.value = true
    error.value = null
    try {
      const list = await props.load({ classId: target.classroom.id, subjectId: target.subject.id })
      if (current === seq) items.value = list
    } catch (err) {
      if (current !== seq) return
      items.value = []
      error.value = err
    } finally {
      if (current === seq) loading.value = false
    }
  },
)

const remaining = computed(() => (props.target ? remainingHours(props.target.cell) : null))
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="target ? `${target.subject.name} · ${target.classroom.name}` : ''"
    :style="{ width: 'min(36rem, calc(100vw - 2rem))' }"
    modal
  >
    <div v-if="target" class="form-stack">
      <div class="tag-list">
        <PairStatusTag :pair="target.cell" />
        <span v-if="target.cell.status">{{ pairHours(target.cell) }}</span>
        <span v-if="remaining" class="text-muted">sisa {{ remaining }} JP</span>
      </div>
      <Message v-if="target.cell.allocated === null" severity="info" :closable="false">
        Mapel ini belum ada di struktur kurikulum tingkat {{ target.classroom.gradeLevel }}, jadi
        JP-nya tidak dibatasi.
      </Message>
      <div v-if="loading" class="center-block"><ProgressSpinner style="width: 2rem" /></div>
      <Message v-else-if="error" severity="error" :closable="false">{{ error.message }}</Message>
      <p v-else-if="!items.length" class="text-muted" data-testid="cell-empty">
        Belum ada guru yang ditugaskan.
      </p>
      <ul v-else class="assign-teachers">
        <li v-for="item in items" :key="item.id">
          <div>
            <strong>{{ item.teacher.name }}</strong>
            <div class="text-muted">{{ roleLabel(item.role) }} · {{ item.hoursPerWeek }} JP</div>
            <div v-if="item.notes" class="text-muted">{{ item.notes }}</div>
          </div>
          <div class="row-actions">
            <Button
              v-if="can.update"
              icon="pi pi-pencil"
              severity="secondary"
              text
              rounded
              :disabled="!canWrite"
              :aria-label="`Ubah ${item.teacher.name}`"
              @click="$emit('edit', item)"
            />
            <Button
              v-if="can.delete"
              icon="pi pi-trash"
              severity="danger"
              text
              rounded
              :disabled="!canWrite"
              :aria-label="`Hapus ${item.teacher.name}`"
              @click="$emit('remove', item)"
            />
          </div>
        </li>
      </ul>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <Button label="Tutup" severity="secondary" outlined @click="visible = false" />
        <Button
          v-if="can.create"
          label="Tambah guru"
          icon="pi pi-plus"
          :disabled="!canWrite || loading"
          data-testid="cell-add"
          @click="$emit('add', items)"
        />
      </div>
    </template>
  </Dialog>
</template>
