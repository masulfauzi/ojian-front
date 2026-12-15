<script setup>
import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import EmptyState from '@/shared/components/EmptyState.vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import FormDatePicker from '@/shared/components/form/FormDatePicker.vue'
import FormInputText from '@/shared/components/form/FormInputText.vue'
import FormSelect from '@/shared/components/form/FormSelect.vue'
import { useConfirm } from '@/shared/composables/useConfirm'
import { useNotify } from '@/shared/composables/useNotify'
import { useQueryState } from '@/shared/composables/useQueryState'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { formatDate } from '@/shared/utils/format'
import { useAuthStore } from '@/modules/auth'
import { SchoolContextBar, useAcademicCalendar, useSchoolContext } from '@/modules/academic'
import { listClassOptions } from '@/modules/classroom'
import { createEvent, getEvent, updateEvent } from '../api/examevent.api'
import ClassPicker from '../components/ClassPicker.vue'
import {
  EVENT_CATEGORIES,
  MAX_EVENT_DAYS,
  STATUS_ACTIVE,
  STATUS_AWAITING_PAYMENT,
  STATUS_DRAFT,
} from '../constants'
import { emptyEvent, eventSchema, lastAllowedDay } from '../schemas/examevent.schema'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const notify = useNotify()
const { ask } = useConfirm()

const { query, update } = useQueryState({ school_id: { type: 'string' } })
const school = useSchoolContext({ query, update })
const scope = () => ({ schoolId: school.scopeId.value })
const calendar = useAcademicCalendar(school.scopeId, school.ready)

const isEdit = computed(() => Boolean(route.params.id))
const event = ref(null)
const classes = ref([])
const loadError = ref(null)
const loaded = ref(false)
const saved = ref(false)

// Yang boleh diubah mengikuti backend: draf = semua; aktif = nama & tanggal; menunggu
// pembayaran = nama saja; selesai/dibatalkan = tidak ada.
const isDraft = computed(() => !event.value || event.value.status === STATUS_DRAFT)
const datesEditable = computed(() => isDraft.value || event.value.status === STATUS_ACTIVE)

const form = useForm({
  validationSchema: toTypedSchema(
    eventSchema((id) => calendar.semesterOf(id), {
      // Tanggal yang tidak diubah pada event yang sudah diajukan tidak divalidasi ulang.
      original: () => (isDraft.value ? null : event.value),
    }),
  ),
})
const applyServerErrors = useServerErrors(form, {
  // 409 saat mengubah tanggal: sudah ada jadwal yang dimulai.
  statusFields: { 409: () => (datesEditable.value && !isDraft.value ? 'startsOn' : null) },
})
const values = computed(() => form.values)

const semesterOptions = computed(() =>
  calendar.semesters.value.map((s) => ({ value: s.id, label: s.label })),
)
const semester = computed(() => calendar.semesterOf(values.value.semesterId))
const maxEnd = computed(() => {
  const limit = values.value.startsOn ? lastAllowedDay(values.value.startsOn) : null
  const end = semester.value?.endDate ?? null
  if (!limit || !end) return limit ?? end
  return limit < end ? limit : end
})
const semesterHint = computed(() =>
  semester.value
    ? `${formatDate(semester.value.startDate)} – ${formatDate(semester.value.endDate)}`
    : '',
)

async function load() {
  loadError.value = null
  loaded.value = false
  try {
    event.value = isEdit.value ? await getEvent(route.params.id, scope()) : null
    const current = event.value
    if (
      current &&
      ![STATUS_DRAFT, STATUS_AWAITING_PAYMENT, STATUS_ACTIVE].includes(current.status)
    ) {
      loadError.value = { message: 'Event yang sudah selesai atau dibatalkan tidak dapat diubah.' }
      return
    }
    form.resetForm({
      values: current
        ? {
            name: current.name,
            category: current.category,
            semesterId: current.semesterId,
            startsOn: current.startsOn,
            endsOn: current.endsOn,
            classIds: current.classes.map((c) => c.id),
          }
        : { ...emptyEvent(), semesterId: calendar.activeSemester.value?.id ?? null },
    })
    loaded.value = true
  } catch (error) {
    loadError.value = error
  }
}

watch(
  () => [route.params.id, school.ready.value],
  ([, ready]) => ready && load(),
  { immediate: true },
)

// Semester aktif dimuat terpisah: isi bila belum dipilih (sebagai nilai awal, bukan perubahan).
watch(
  () => calendar.activeSemester.value,
  (active) => {
    if (!isEdit.value && loaded.value && !values.value.semesterId && active)
      form.resetField('semesterId', { value: active.id })
  },
)

// Kelas sasaran mengikuti tahun pelajaran semester. Event yang sudah diajukan: hanya kelasnya.
let classSeq = 0
watch(
  () => [loaded.value, semester.value?.academicYearId, isDraft.value],
  async ([ready, academicYearId, draft]) => {
    const seq = ++classSeq
    if (!ready) return
    if (!draft) {
      classes.value = event.value.classes
      return
    }
    if (!academicYearId) return
    try {
      const list = await listClassOptions({ ...scope(), academicYearId })
      if (seq !== classSeq) return
      classes.value = list
      // Kelas dari tahun pelajaran lain tidak berlaku untuk semester yang dipilih.
      const valid = new Set(list.map((c) => c.id))
      const kept = (values.value.classIds ?? []).filter((id) => valid.has(id))
      if (kept.length !== (values.value.classIds ?? []).length) form.setFieldValue('classIds', kept)
    } catch (error) {
      if (seq === classSeq) notify.error(error)
    }
  },
)

const linkQuery = computed(() => (school.scopeId.value ? { school_id: school.scopeId.value } : {}))

const onSubmit = form.handleSubmit(async (formValues) => {
  try {
    const result = isEdit.value
      ? await updateEvent(event.value.id, formValues, scope())
      : await createEvent(formValues)
    saved.value = true
    notify.success(
      isEdit.value ? 'Event diperbarui' : 'Event dibuat sebagai draf. Periksa lalu ajukan.',
    )
    router.replace({
      name: 'exam-event-detail',
      params: { id: result.id },
      query: linkQuery.value,
    })
  } catch (error) {
    if (!applyServerErrors(error)) notify.error(error)
  }
})

onBeforeRouteLeave(async () => {
  if (saved.value || !form.meta.value.dirty) return true
  return ask({
    header: 'Perubahan belum disimpan',
    message: 'Data event belum disimpan. Tinggalkan halaman ini?',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Tinggalkan',
    danger: true,
  })
})

const back = () =>
  isEdit.value
    ? router.push({
        name: 'exam-event-detail',
        params: { id: route.params.id },
        query: linkQuery.value,
      })
    : router.push({ name: 'exam-events' })
</script>

<template>
  <div class="page">
    <PageHeader
      :title="isEdit ? 'Ubah event ujian' : 'Buat event ujian'"
      :description="`Satu event maksimal ${MAX_EVENT_DAYS} hari dan berada di dalam satu semester`"
    >
      <template #actions>
        <Button label="Batal" severity="secondary" text @click="back" />
        <Button
          type="submit"
          form="event-form"
          :label="isEdit ? 'Simpan' : 'Simpan draf'"
          icon="pi pi-check"
          :loading="form.isSubmitting.value"
          :disabled="!loaded || form.isSubmitting.value"
        />
      </template>
    </PageHeader>

    <SchoolContextBar :context="school" />

    <EmptyState
      v-if="auth.isPlatformUser && !isEdit"
      icon="pi pi-lock"
      title="Hanya pengguna sekolah yang dapat membuat event ujian"
    />
    <EmptyState
      v-else-if="loadError"
      icon="pi pi-exclamation-circle"
      title="Event tidak dapat diubah"
      :description="loadError.message"
    />
    <div v-else-if="!loaded && school.ready.value" class="center-block">
      <ProgressSpinner style="width: 3rem" />
    </div>

    <form v-else-if="loaded" id="event-form" class="form-stack" novalidate @submit="onSubmit">
      <Message v-if="!isDraft" severity="info" :closable="false" icon="pi pi-lock">
        <template v-if="datesEditable">
          Event sudah aktif: hanya nama dan tanggal yang bisa diubah. Tanggal terkunci setelah ada
          jadwal yang dimulai.
        </template>
        <template v-else>Event menunggu pembayaran: hanya nama yang bisa diubah.</template>
      </Message>

      <Card>
        <template #title>Data event</template>
        <template #content>
          <div class="form-grid">
            <FormInputText
              class="form-grid__full"
              name="name"
              label="Nama event"
              placeholder="PAS Ganjil 2026/2027"
              required
            />
            <FormSelect
              name="category"
              label="Jenis ujian"
              :options="EVENT_CATEGORIES"
              :disabled="!isDraft"
              required
            />
            <FormSelect
              name="semesterId"
              label="Semester"
              :options="semesterOptions"
              :hint="semesterHint"
              :disabled="!isDraft"
              required
            />
            <FormDatePicker
              name="startsOn"
              label="Tanggal mulai"
              :min-date="semester?.startDate"
              :max-date="semester?.endDate"
              :disabled="!datesEditable"
              required
            />
            <FormDatePicker
              name="endsOn"
              label="Tanggal selesai"
              :min-date="values.startsOn || semester?.startDate"
              :max-date="maxEnd"
              :hint="`Maksimal ${MAX_EVENT_DAYS} hari, termasuk tanggal mulai dan selesai.`"
              :disabled="!datesEditable"
              required
            />
          </div>
        </template>
      </Card>

      <Card>
        <template #title>Kelas sasaran</template>
        <template #content>
          <p class="text-muted">
            Siswa aktif di kelas ini menjadi peserta dan dasar tagihan saat event diajukan. Boleh
            dilengkapi nanti sebelum event diajukan.
          </p>
          <ClassPicker
            v-if="classes.length"
            name="classIds"
            :classes="classes"
            :disabled="!isDraft"
          />
          <EmptyState
            v-else
            icon="pi pi-sitemap"
            title="Belum ada kelas"
            description="Pilih semester, atau tambahkan kelas pada tahun pelajaran semester ini."
          />
        </template>
      </Card>
    </form>
  </div>
</template>
