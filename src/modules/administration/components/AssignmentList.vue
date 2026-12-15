<script setup>
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Tag from 'primevue/tag'
import EmptyState from '@/shared/components/EmptyState.vue'
import { ROLE_MAIN, roleLabel } from '../constants'

defineProps({
  items: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  can: { type: Object, required: true },
  canWrite: { type: Boolean, default: true },
  filtered: { type: Boolean, default: false },
})
defineEmits(['edit', 'remove'])
</script>

<template>
  <DataTable
    :value="items"
    :loading="loading"
    data-key="id"
    :rows="25"
    :paginator="items.length > 25"
    paginator-template="PrevPageLink PageLinks NextPageLink CurrentPageReport"
    current-page-report-template="{first}–{last} dari {totalRecords}"
    striped-rows
    scrollable
  >
    <template #empty>
      <EmptyState
        icon="pi pi-users"
        :title="filtered ? 'Tidak ada yang cocok dengan filter' : 'Belum ada tugas mengajar'"
      />
    </template>
    <Column header="Guru">
      <template #body="{ data }">
        {{ data.teacher.name }}
        <div class="text-muted">{{ data.teacher.username }}</div>
      </template>
    </Column>
    <Column header="Mata pelajaran">
      <template #body="{ data }">
        {{ data.subject.name }}
        <div v-if="data.notes" class="text-muted">{{ data.notes }}</div>
      </template>
    </Column>
    <Column header="Kelas">
      <template #body="{ data }">{{ data.class.name }}</template>
    </Column>
    <Column header="JP" field="hoursPerWeek" />
    <Column header="Peran">
      <template #body="{ data }">
        <Tag
          :value="roleLabel(data.role)"
          :severity="data.role === ROLE_MAIN ? 'info' : 'secondary'"
        />
      </template>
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
            :aria-label="`Ubah ${data.teacher.name} ${data.subject.name} ${data.class.name}`"
            @click="$emit('edit', data)"
          />
          <Button
            v-if="can.delete"
            icon="pi pi-trash"
            severity="danger"
            text
            rounded
            :disabled="!canWrite"
            :aria-label="`Hapus ${data.teacher.name} ${data.subject.name} ${data.class.name}`"
            @click="$emit('remove', data)"
          />
        </div>
      </template>
    </Column>
  </DataTable>
</template>
