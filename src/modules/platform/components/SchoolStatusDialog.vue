<script setup>
import Message from 'primevue/message'
import NoteDialog from '@/shared/components/NoteDialog.vue'
import { setSchoolActive } from '../api/console.api'

/** Aktifkan/nonaktifkan sekolah dengan alasan. Arahnya mengikuti status sekolah saat ini. */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** { id, name, isActive, students, teachers } */
  school: { type: Object, required: true },
})
const emit = defineEmits(['changed'])

async function submit(reason) {
  emit(
    'changed',
    await setSchoolActive(props.school.id, { isActive: !props.school.isActive, reason }),
  )
}
</script>

<template>
  <NoteDialog
    v-model:visible="visible"
    :header="school.isActive ? `Nonaktifkan ${school.name}?` : `Aktifkan ${school.name}?`"
    label="Alasan"
    field="reason"
    placeholder="Mis. permintaan kepala sekolah"
    :confirm-label="school.isActive ? 'Nonaktifkan sekolah' : 'Aktifkan sekolah'"
    :confirm-icon="school.isActive ? 'pi pi-ban' : 'pi pi-check'"
    :danger="school.isActive"
    :maxlength="500"
    :submit="submit"
  >
    <Message v-if="school.isActive" severity="warn" :closable="false" data-testid="school-effect">
      Semua pengguna sekolah ini ({{ school.students }} siswa, {{ school.teachers }} guru, dan
      admin) tidak bisa masuk lagi. Yang sedang masuk keluar paling lambat saat token aksesnya
      habis. Data, langganan, dan tagihan tidak berubah.
    </Message>
    <Message v-else severity="info" :closable="false" data-testid="school-effect">
      Pengguna sekolah ini bisa masuk kembali. Langganan yang sudah berakhir tidak ikut aktif.
    </Message>
  </NoteDialog>
</template>
