<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import { formatDate } from '@/shared/utils/format'
import { fetchExamTrial } from '@/modules/billing'
import { submitEvent } from '../api/examevent.api'
import { submitBill } from '../utils/bill'
import { submitBlockers } from '../utils/submit'
import EventBill from './EventBill.vue'

// Konfirmasi pengajuan event beserta rincian tagihan. Hasil akhir (menunggu pembayaran atau
// langsung aktif karena jatah trial) selalu mengikuti respons backend.
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  event: { type: Object, required: true },
  schoolId: { type: String, default: null },
})
const emit = defineEmits(['submitted'])

// undefined = status jatah trial tidak dapat dibaca (tanpa hak lihat Langganan & Tagihan).
const trial = ref(null)
const loading = ref(false)
const saving = ref(false)
const errors = ref([])

const bill = computed(() => submitBill(props.event.summary, trial.value ?? null))
const blockers = computed(() => submitBlockers(props.event))

watch(
  visible,
  async (open) => {
    if (!open) return
    errors.value = []
    loading.value = true
    trial.value = await fetchExamTrial({ schoolId: props.schoolId }).catch(() => undefined)
    loading.value = false
  },
  { immediate: true },
)

async function save() {
  saving.value = true
  errors.value = []
  try {
    const event = await submitEvent(props.event.id, { schoolId: props.schoolId })
    visible.value = false
    emit('submitted', event)
  } catch (error) {
    const details = Object.values(error.fieldErrors ?? {})
    errors.value = details.length ? details : [error.message]
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    header="Ajukan event ujian"
    :style="{ width: 'min(32rem, calc(100vw - 2rem))' }"
    :closable="!saving"
    modal
  >
    <div class="form-stack">
      <p>
        <strong>{{ event.name }}</strong
        ><br />
        <span class="text-muted"
          >{{ formatDate(event.startsOn) }} – {{ formatDate(event.endsOn) }} ·
          {{ event.classes.length }} kelas</span
        >
      </p>

      <EventBill :bill="bill" />

      <Message v-if="bill.isTrial" severity="success" :closable="false" data-testid="submit-trial">
        Memakai jatah trial: tagihan Rp0 dan event <strong>langsung aktif</strong>. Jatah trial
        hanya bisa dipakai satu kali.
      </Message>
      <Message v-else severity="info" :closable="false" data-testid="submit-invoice">
        Invoice diterbitkan dan event aktif setelah pembayaran dikonfirmasi. Bila belum dibayar
        sampai {{ formatDate(event.endsOn) }} lewat, event dibatalkan otomatis.
      </Message>
      <Message v-if="bill.trialExceeded" severity="warn" :closable="false">
        Jatah trial hanya untuk event dengan maksimal {{ bill.trialLimit }} peserta, jadi event ini
        ditagih penuh. Kurangi kelas sasaran bila ingin memakai jatah trial.
      </Message>
      <small v-if="trial === undefined" class="text-muted"
        >Bila sekolah masih memiliki jatah trial, tagihan akhir bisa menjadi Rp0.</small
      >

      <p class="text-muted">
        Setelah diajukan, jenis ujian, semester, dan kelas sasaran tidak dapat diubah. Daftar
        peserta diambil dari siswa aktif saat ini.
      </p>

      <Message
        v-for="text in [...blockers, ...errors]"
        :key="text"
        severity="error"
        :closable="false"
        >{{ text }}</Message
      >
    </div>
    <template #footer>
      <div class="dialog-footer">
        <Button
          label="Kembali"
          severity="secondary"
          outlined
          :disabled="saving"
          @click="visible = false"
        />
        <Button
          label="Ajukan"
          icon="pi pi-send"
          data-testid="submit-confirm"
          :loading="saving"
          :disabled="loading || blockers.length > 0"
          @click="save"
        />
      </div>
    </template>
  </Dialog>
</template>
