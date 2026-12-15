<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useNotify } from '@/shared/composables/useNotify'
import { useQueryState } from '@/shared/composables/useQueryState'
import { formatDate } from '@/shared/utils/format'
import { formatZoned } from '@/shared/utils/zonedTime'
import { useCan } from '@/modules/auth'
import { SchoolContextBar, TERM_GANJIL, semesterLabel, useSchoolContext } from '@/modules/academic'
import { BILLING_MENU_CODE, useProductStore } from '@/modules/billing'
import { cancelEvent, deleteEvent, getEvent } from '../api/examevent.api'
import AddParticipantsDialog from '../components/AddParticipantsDialog.vue'
import EventInvoicesTab from '../components/EventInvoicesTab.vue'
import EventSchedulesTab from '../components/EventSchedulesTab.vue'
import EventStatusTag from '../components/EventStatusTag.vue'
import EventStudentsTab from '../components/EventStudentsTab.vue'
import EventSummary from '../components/EventSummary.vue'
import SubmitEventDialog from '../components/SubmitEventDialog.vue'
import {
  EVENT_MENU_CODE,
  STATUS_ACTIVE,
  STATUS_AWAITING_PAYMENT,
  STATUS_CANCELLED,
  STATUS_CLOSED,
  STATUS_DRAFT,
  eventCategoryLabel,
} from '../constants'

const route = useRoute()
const router = useRouter()
const can = useCan(EVENT_MENU_CODE)
const canSchedules = useCan('exam_schedules')
const canStudents = useCan('students')
const canBilling = useCan(BILLING_MENU_CODE)
const products = useProductStore()
const notify = useNotify()
const { ask, confirmDelete } = useConfirm()

const { query, update } = useQueryState({
  school_id: { type: 'string' },
  tab: { type: 'string', options: ['participants', 'schedules', 'invoices'] },
})
const school = useSchoolContext({ query, update })
const scope = () => ({ schoolId: school.scopeId.value })
const linkQuery = computed(() => (school.scopeId.value ? { school_id: school.scopeId.value } : {}))
const tab = computed({
  get: () => query.value.tab || 'participants',
  set: (value) => update({ tab: value === 'participants' ? '' : value }),
})

const event = ref(null)
const loadError = ref(null)
const busy = ref(false)
const submitVisible = ref(false)
const addVisible = ref(false)
const invoiceVersion = ref(0)

const status = computed(() => event.value?.status)
const isDraft = computed(() => status.value === STATUS_DRAFT)
const canEdit = computed(
  () =>
    can.value.update &&
    [STATUS_DRAFT, STATUS_AWAITING_PAYMENT, STATUS_ACTIVE].includes(status.value),
)
const canCancel = computed(
  () => can.value.update && [STATUS_DRAFT, STATUS_AWAITING_PAYMENT].includes(status.value),
)
// Daftar siswa diperlukan untuk memilih peserta tambahan.
const canAdd = computed(
  () => can.value.update && canStudents.value.view && status.value === STATUS_ACTIVE,
)
const semesterName = computed(() =>
  semesterLabel(
    event.value.academicYearName,
    event.value.semesterTerm === TERM_GANJIL ? 'Ganjil' : 'Genap',
  ),
)

async function load() {
  loadError.value = null
  try {
    event.value = await getEvent(route.params.id, scope())
  } catch (error) {
    loadError.value = error
  }
}

watch(
  () => [route.params.id, school.ready.value],
  ([id, ready]) => {
    if (!id || !ready) return
    event.value = null
    load()
  },
  { immediate: true },
)

function onSubmitted(updated) {
  event.value = updated
  if (updated.status === STATUS_ACTIVE)
    notify.success('Event langsung aktif memakai jatah trial. Jadwal ujian sudah bisa dibuat.')
  else notify.success('Event diajukan. Selesaikan pembayaran agar event aktif.')
  // Jatah trial ujian mungkin baru saja terpakai.
  products.refresh()
}

async function cancel() {
  const awaiting = status.value === STATUS_AWAITING_PAYMENT
  const ok = await ask({
    header: 'Batalkan event',
    message: `${event.value.name} akan dibatalkan${
      awaiting ? ' beserta tagihannya yang belum dibayar' : ''
    }. Event yang dibatalkan tidak dapat diaktifkan lagi.`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Batalkan event',
    rejectLabel: 'Kembali',
    danger: true,
  })
  if (!ok) return
  busy.value = true
  try {
    event.value = await cancelEvent(event.value.id, scope())
    notify.success('Event dibatalkan')
  } catch (error) {
    notify.error(error)
  } finally {
    busy.value = false
  }
}

async function remove() {
  if (!(await confirmDelete(`event ${event.value.name}`))) return
  busy.value = true
  try {
    await deleteEvent(event.value.id, scope())
    notify.success('Event dihapus')
    router.replace({ name: 'exam-events', query: linkQuery.value })
  } catch (error) {
    notify.error(error)
  } finally {
    busy.value = false
  }
}

function onRequested() {
  invoiceVersion.value += 1
  load()
}
</script>

<template>
  <div class="page">
    <PageHeader
      :title="event?.name ?? 'Event ujian'"
      :description="event ? eventCategoryLabel(event.category) : ''"
    >
      <template #actions>
        <Button
          label="Event"
          icon="pi pi-arrow-left"
          severity="secondary"
          outlined
          @click="router.push({ name: 'exam-events', query: linkQuery })"
        />
        <template v-if="event">
          <Button
            v-if="isDraft && can.delete"
            label="Hapus"
            icon="pi pi-trash"
            severity="danger"
            text
            :disabled="busy"
            @click="remove"
          />
          <Button
            v-if="canCancel"
            label="Batalkan"
            icon="pi pi-ban"
            severity="danger"
            text
            :disabled="busy"
            @click="cancel"
          />
          <Button
            v-if="canEdit"
            label="Ubah"
            icon="pi pi-pencil"
            severity="secondary"
            outlined
            @click="
              router.push({ name: 'exam-event-edit', params: { id: event.id }, query: linkQuery })
            "
          />
          <Button
            v-if="isDraft && can.update"
            label="Ajukan"
            icon="pi pi-send"
            :disabled="busy"
            @click="submitVisible = true"
          />
          <Button
            v-if="canAdd"
            label="Tambah peserta"
            icon="pi pi-user-plus"
            @click="addVisible = true"
          />
        </template>
      </template>
    </PageHeader>

    <SchoolContextBar :context="school" />

    <EmptyState
      v-if="loadError"
      icon="pi pi-exclamation-circle"
      title="Event tidak dapat dimuat"
      :description="loadError.message"
    />
    <div v-else-if="!event && school.ready.value" class="center-block">
      <ProgressSpinner style="width: 3rem" />
    </div>

    <template v-else-if="event">
      <Message v-if="isDraft" severity="info" :closable="false">
        Event masih draf.
        <template v-if="can.update">
          Periksa tanggal dan kelas sasaran, lalu <strong>Ajukan</strong> agar jadwal ujian bisa
          dibuat.
        </template>
        <template v-else>Jadwal ujian bisa dibuat setelah event diajukan dan aktif.</template>
      </Message>
      <Message v-else-if="status === STATUS_AWAITING_PAYMENT" severity="warn" :closable="false">
        Menunggu pembayaran. Event dibatalkan otomatis bila belum dibayar sampai
        {{ formatDate(event.endsOn) }} lewat.
      </Message>
      <Message v-else-if="status === STATUS_CLOSED" severity="secondary" :closable="false">
        Event sudah selesai dan hanya dapat dilihat. Siswa tidak dapat memulai ujian lagi.
      </Message>
      <Message
        v-else-if="status === STATUS_CANCELLED"
        severity="error"
        :closable="false"
        data-testid="cancel-reason"
      >
        Event dibatalkan. Alasan: {{ event.cancelReason || 'tidak dicantumkan' }}
      </Message>

      <EventSummary :event="event" />

      <Card>
        <template #content>
          <dl class="detail-list">
            <dt>Status</dt>
            <dd><EventStatusTag :status="event.status" /></dd>
            <dt>Tanggal</dt>
            <dd>
              {{ formatDate(event.startsOn) }} – {{ formatDate(event.endsOn) }}
              <span class="text-muted">({{ event.days }} hari)</span>
            </dd>
            <dt>Semester</dt>
            <dd>{{ semesterName }}</dd>
            <dt>Kelas sasaran</dt>
            <dd>
              <span v-if="event.classes.length" class="tag-list">
                <Tag v-for="c in event.classes" :key="c.id" :value="c.name" severity="secondary" />
              </span>
              <span v-else class="text-muted">Belum dipilih</span>
            </dd>
            <dt>Dibuat oleh</dt>
            <dd>{{ event.creatorName ?? '-' }}</dd>
            <template v-if="event.submittedAt">
              <dt>Diajukan</dt>
              <dd>{{ formatZoned(event.submittedAt, event.timezone) }}</dd>
            </template>
            <template v-if="event.activatedAt">
              <dt>Aktif sejak</dt>
              <dd>{{ formatZoned(event.activatedAt, event.timezone) }}</dd>
            </template>
            <template v-if="event.closedAt">
              <dt>Selesai</dt>
              <dd>{{ formatZoned(event.closedAt, event.timezone) }}</dd>
            </template>
            <template v-if="event.cancelledAt">
              <dt>Dibatalkan</dt>
              <dd>{{ formatZoned(event.cancelledAt, event.timezone) }}</dd>
            </template>
          </dl>
        </template>
      </Card>

      <Tabs v-model:value="tab" lazy>
        <TabList>
          <Tab value="participants"><i class="pi pi-users" aria-hidden="true" /> Peserta</Tab>
          <Tab v-if="canSchedules.view" value="schedules"
            ><i class="pi pi-calendar" aria-hidden="true" /> Jadwal</Tab
          >
          <Tab v-if="canBilling.view" value="invoices"
            ><i class="pi pi-receipt" aria-hidden="true" /> Tagihan</Tab
          >
        </TabList>
        <TabPanels>
          <TabPanel value="participants">
            <EventStudentsTab
              :event="event"
              :school-id="school.scopeId.value"
              :can-add="canAdd"
              @add="addVisible = true"
            />
          </TabPanel>
          <TabPanel v-if="canSchedules.view" value="schedules">
            <EventSchedulesTab :event="event" :school-id="school.scopeId.value" />
          </TabPanel>
          <TabPanel v-if="canBilling.view" value="invoices">
            <EventInvoicesTab
              :event="event"
              :school-id="school.scopeId.value"
              :version="invoiceVersion"
            />
          </TabPanel>
        </TabPanels>
      </Tabs>

      <SubmitEventDialog
        v-model:visible="submitVisible"
        :event="event"
        :school-id="school.scopeId.value"
        @submitted="onSubmitted"
      />
      <AddParticipantsDialog
        v-model:visible="addVisible"
        :event="event"
        :school-id="school.scopeId.value"
        @requested="onRequested"
      />
    </template>
  </div>
</template>
