<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import EmptyState from '@/shared/components/EmptyState.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { formatNumber, formatRupiah } from '@/shared/utils/format'
import { listActiveStudents } from '@/modules/student'
import { listEventStudents, requestParticipants } from '../api/examevent.api'
import { MAX_ADDON_STUDENTS } from '../constants'

// Minta peserta tambahan untuk event aktif: pilih siswa aktif yang belum terdaftar → invoice
// tambahan. Siswa baru menjadi peserta setelah invoice lunas.
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  event: { type: Object, required: true },
  schoolId: { type: String, default: null },
})
const emit = defineEmits(['requested'])
const notify = useNotify()

const TARGET = 'target'
const ALL = 'all'

const students = ref([])
const selected = ref([])
const search = ref('')
const classFilter = ref(TARGET)
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const result = ref(null)

const targetIds = computed(() => new Set(props.event.classes.map((c) => c.id)))
const classOptions = computed(() => [
  { value: TARGET, label: 'Kelas sasaran event' },
  { value: ALL, label: 'Semua siswa aktif' },
  ...props.event.classes.map((c) => ({ value: c.id, label: c.name })),
])

const filtered = computed(() => {
  const text = search.value.trim().toLowerCase()
  return students.value.filter((s) => {
    if (classFilter.value === TARGET && !targetIds.value.has(s.class?.id)) return false
    if (![TARGET, ALL].includes(classFilter.value) && s.class?.id !== classFilter.value)
      return false
    return (
      !text || [s.name, s.nis, s.nisn].some((value) => (value ?? '').toLowerCase().includes(text))
    )
  })
})

// Event trial berharga Rp0; peserta tambahannya ditagih dengan harga berlaku (dihitung backend).
const price = computed(() => props.event.pricePerParticipant || null)
const tooMany = computed(() => selected.value.length > MAX_ADDON_STUDENTS)

watch(
  visible,
  async (open) => {
    if (!open) return
    students.value = []
    selected.value = []
    search.value = ''
    classFilter.value = TARGET
    error.value = ''
    result.value = null
    loading.value = true
    try {
      const scope = { schoolId: props.schoolId }
      const [active, registered] = await Promise.all([
        listActiveStudents({ ...scope, semesterId: props.event.semesterId }),
        listEventStudents(props.event.id, scope),
      ])
      const taken = new Set(registered.map((s) => s.studentId))
      students.value = active.filter((s) => !taken.has(s.id))
    } catch (err) {
      notify.error(err)
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

async function save() {
  saving.value = true
  error.value = ''
  try {
    result.value = await requestParticipants(
      props.event.id,
      selected.value.map((s) => s.id),
      { schoolId: props.schoolId },
    )
    emit('requested', result.value)
  } catch (err) {
    error.value = err.fieldErrors?.studentIds ?? err.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Tambah peserta event"
    :style="{ width: 'min(46rem, calc(100vw - 2rem))' }"
    :closable="!saving"
    modal
  >
    <div v-if="result" class="form-stack" data-testid="addon-result">
      <Message severity="success" :closable="false">
        Invoice peserta tambahan <strong>{{ result.invoiceNumber }}</strong> diterbitkan.
      </Message>
      <dl class="detail-list">
        <dt>Peserta tambahan</dt>
        <dd>{{ formatNumber(result.participants) }} siswa</dd>
        <dt>Harga per peserta</dt>
        <dd>{{ formatRupiah(result.pricePerParticipant) }}</dd>
        <dt>Total tagihan</dt>
        <dd>
          <strong>{{ formatRupiah(result.amount) }}</strong>
        </dd>
      </dl>
      <p class="text-muted">
        Siswa menjadi peserta event setelah invoice lunas. Setelah itu buka jadwal yang sudah
        dipublikasikan lalu pilih <strong>Sinkronkan dari kelas</strong>, atau
        <strong>Tambah peserta</strong> untuk siswa di luar kelas jadwal.
      </p>
    </div>

    <div v-else class="form-stack">
      <p class="text-muted">
        Pilih siswa aktif yang belum terdaftar. Invoice tambahan diterbitkan untuk siswa yang
        dipilih.
      </p>
      <div class="toolbar">
        <IconField class="toolbar__search">
          <InputIcon class="pi pi-search" />
          <InputText
            v-model="search"
            placeholder="Cari nama, NIS, atau NISN"
            aria-label="Cari siswa"
            fluid
          />
        </IconField>
        <Select
          v-model="classFilter"
          class="toolbar__filter--wide"
          :options="classOptions"
          option-label="label"
          option-value="value"
          aria-label="Filter kelas"
        />
      </div>
      <DataTable
        v-model:selection="selected"
        :value="filtered"
        :loading="loading"
        data-key="id"
        size="small"
        paginator
        :rows="10"
        :always-show-paginator="false"
      >
        <template #empty>
          <EmptyState
            icon="pi pi-users"
            title="Tidak ada siswa yang belum terdaftar"
            description="Ubah filter kelas untuk mencari siswa di luar kelas sasaran."
          />
        </template>
        <Column selection-mode="multiple" header-style="width: 3rem" />
        <Column header="Siswa">
          <template #body="{ data }">
            {{ data.name }}
            <div class="text-muted">{{ data.nis }}</div>
          </template>
        </Column>
        <Column header="Kelas">
          <template #body="{ data }">{{ data.class?.name ?? '-' }}</template>
        </Column>
      </DataTable>

      <Message v-if="selected.length" severity="secondary" :closable="false">
        {{ formatNumber(selected.length) }} siswa dipilih<template v-if="price">
          × {{ formatRupiah(price) }} =
          <strong>{{ formatRupiah(selected.length * price) }}</strong></template
        ><template v-else>; ditagih dengan harga per peserta yang berlaku</template>.
      </Message>
      <Message v-if="tooMany" severity="warn" :closable="false">
        Maksimal {{ MAX_ADDON_STUDENTS }} siswa per permintaan.
      </Message>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <Button v-if="result" label="Selesai" icon="pi pi-check" @click="visible = false" />
        <template v-else>
          <Button
            label="Batal"
            severity="secondary"
            outlined
            :disabled="saving"
            @click="visible = false"
          />
          <Button
            label="Terbitkan invoice"
            icon="pi pi-receipt"
            :loading="saving"
            :disabled="!selected.length || tooMany"
            @click="save"
          />
        </template>
      </div>
    </template>
  </Dialog>
</template>
