<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import EmptyState from '@/shared/components/EmptyState.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { formatNumber } from '@/shared/utils/format'
import { listEventStudents } from '../api/examevent.api'
import { STATUS_ACTIVE, STATUS_DRAFT, STUDENT_SOURCES } from '../constants'

const props = defineProps({
  event: { type: Object, required: true },
  schoolId: { type: String, default: null },
  canAdd: { type: Boolean, default: false },
})
defineEmits(['add'])
const notify = useNotify()

const students = ref([])
const loading = ref(false)
const search = ref('')

const unregistered = computed(() =>
  props.event.status === STATUS_ACTIVE ? (props.event.summary?.unregistered ?? 0) : 0,
)
const filtered = computed(() => {
  const text = search.value.trim().toLowerCase()
  if (!text) return students.value
  return students.value.filter((s) =>
    [s.name, s.nis, s.nisn, s.className].some((v) => (v ?? '').toLowerCase().includes(text)),
  )
})

watch(
  () => [props.event.id, props.event.status, props.event.summary?.registered],
  async () => {
    if (props.event.status === STATUS_DRAFT) {
      students.value = []
      return
    }
    loading.value = true
    try {
      students.value = await listEventStudents(props.event.id, { schoolId: props.schoolId })
    } catch (error) {
      notify.error(error)
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="form-stack">
    <Message v-if="unregistered" severity="warn" :closable="false" data-testid="event-unregistered">
      {{ formatNumber(unregistered) }} siswa aktif di kelas sasaran belum terdaftar sebagai peserta
      dan tidak bisa mengikuti ujian.
      {{
        canAdd ? 'Tambahkan lewat invoice tambahan.' : 'Hubungi admin sekolah untuk menambahkan.'
      }}
    </Message>
    <div class="toolbar">
      <IconField class="toolbar__search">
        <InputIcon class="pi pi-search" />
        <InputText
          v-model="search"
          placeholder="Cari nama, NIS, atau kelas"
          aria-label="Cari peserta"
          fluid
        />
      </IconField>
      <Button
        v-if="canAdd"
        label="Tambah peserta"
        icon="pi pi-user-plus"
        outlined
        @click="$emit('add')"
      />
    </div>
    <DataTable
      :value="filtered"
      :loading="loading"
      data-key="studentId"
      size="small"
      striped-rows
      paginator
      :rows="20"
      :always-show-paginator="false"
    >
      <template #empty>
        <EmptyState
          icon="pi pi-users"
          title="Belum ada peserta"
          :description="
            event.status === STATUS_DRAFT
              ? 'Daftar peserta dibentuk dari siswa aktif kelas sasaran saat event diajukan.'
              : ''
          "
        />
      </template>
      <Column header="Siswa">
        <template #body="{ data }">
          {{ data.name }}
          <div class="text-muted">{{ data.nis }}</div>
        </template>
      </Column>
      <Column header="Kelas">
        <template #body="{ data }">{{ data.className ?? '-' }}</template>
      </Column>
      <Column header="Didaftarkan">
        <template #body="{ data }">{{ STUDENT_SOURCES[data.source] ?? data.source }}</template>
      </Column>
    </DataTable>
  </div>
</template>
