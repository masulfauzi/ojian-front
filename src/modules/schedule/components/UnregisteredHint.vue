<script setup>
import { computed } from 'vue'
import Message from 'primevue/message'
import { useCan } from '@/modules/auth'
import { EVENT_MENU_CODE } from '@/modules/examevent'

// Siswa yang belum menjadi peserta event tidak bisa masuk jadwal: arahkan ke "Tambah peserta".
const props = defineProps({
  eventId: { type: String, required: true },
  /** Jumlah siswa dari hasil sinkronisasi; 0 = satu siswa yang ditolak (peserta manual). */
  count: { type: Number, default: 0 },
  schoolId: { type: String, default: null },
})

const can = useCan(EVENT_MENU_CODE)
const to = computed(() => ({
  name: 'exam-event-detail',
  params: { id: props.eventId },
  query: props.schoolId ? { school_id: props.schoolId } : {},
}))
</script>

<template>
  <Message severity="warn" :closable="false" data-testid="unregistered-hint">
    <template v-if="count"
      >{{ count }} siswa kelas target dilewati karena belum terdaftar sebagai peserta
      event.</template
    >
    <template v-else>Siswa belum terdaftar sebagai peserta event.</template>
    {{ ' ' }}
    <RouterLink v-if="can.update" :to="to" class="link-strong">Tambah peserta di event</RouterLink>
    <template v-else>Minta admin sekolah menambahkan peserta di event ujian.</template>
  </Message>
</template>
