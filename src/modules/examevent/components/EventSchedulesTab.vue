<script setup>
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import EmptyState from '@/shared/components/EmptyState.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { DEFAULT_PAGE_SIZE, usePagedList } from '@/shared/composables/usePagedList'
import { formatZonedRange } from '@/shared/utils/zonedTime'
import { useAuthStore, useCan } from '@/modules/auth'
import { ScheduleStateTags, categoryLabel, listSchedules } from '@/modules/schedule'
import { STATUS_ACTIVE } from '../constants'

const props = defineProps({
  event: { type: Object, required: true },
  schoolId: { type: String, default: null },
})

const router = useRouter()
const auth = useAuthStore()
const can = useCan('exam_schedules')
const notify = useNotify()
const list = usePagedList((params) => listSchedules(params))

const linkQuery = computed(() => (props.schoolId ? { school_id: props.schoolId } : {}))
const canCreate = computed(
  () => can.value.create && !auth.isPlatformUser && props.event.status === STATUS_ACTIVE,
)

async function load(page = 1) {
  try {
    await list.fetch({
      schoolId: props.schoolId,
      eventId: props.event.id,
      page,
      limit: DEFAULT_PAGE_SIZE,
    })
  } catch (error) {
    notify.error(error)
  }
}
watch(
  () => props.event.id,
  () => load(),
  { immediate: true },
)

const open = (schedule) =>
  router.push({ name: 'schedule-detail', params: { id: schedule.id }, query: linkQuery.value })
</script>

<template>
  <div class="form-stack">
    <div v-if="canCreate" class="toolbar">
      <Button
        label="Buat jadwal"
        icon="pi pi-plus"
        outlined
        @click="router.push({ name: 'schedule-new', query: { event: event.id } })"
      />
    </div>
    <DataTable
      :value="list.items.value"
      :loading="list.loading.value"
      :total-records="list.meta.value.total"
      :rows="DEFAULT_PAGE_SIZE"
      :first="(list.meta.value.page - 1) * DEFAULT_PAGE_SIZE"
      data-key="id"
      lazy
      paginator
      :always-show-paginator="false"
      striped-rows
      @page="(e) => load(e.page + 1)"
    >
      <template #empty>
        <EmptyState
          icon="pi pi-calendar"
          title="Belum ada jadwal"
          :description="
            canCreate
              ? 'Buat jadwal dari paket ujian yang sudah dipublikasikan.'
              : event.status === STATUS_ACTIVE
                ? ''
                : 'Jadwal dapat dibuat setelah event aktif.'
          "
        />
      </template>
      <Column header="Jadwal">
        <template #body="{ data }">
          <a href="#" class="link-strong" @click.prevent="open(data)">{{ data.title }}</a>
          <div class="text-muted">
            {{ data.subjectName ?? '-' }} · {{ categoryLabel(data.category) }}
          </div>
        </template>
      </Column>
      <Column header="Waktu">
        <template #body="{ data }">{{
          formatZonedRange(data.startsAt, data.endsAt, data.timezone)
        }}</template>
      </Column>
      <Column header="Status">
        <template #body="{ data }"><ScheduleStateTags :schedule="data" /></template>
      </Column>
      <Column header="Pembuat">
        <template #body="{ data }">{{ data.creatorName ?? '-' }}</template>
      </Column>
    </DataTable>
  </div>
</template>
