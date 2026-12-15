<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import { formatDate, formatNumber, formatRupiah } from '@/shared/utils/format'
import { countActiveStudents } from '@/modules/student'
import { requestSubscription } from '../api/billing.api'
import { productLabel } from '../constants'
import { isPerStudent, subscriptionBill } from '../utils/subscription'

// Konfirmasi langganan semester: kuantitas × harga = total. Jumlah yang ditagih tetap mengikuti
// invoice dari backend (siswa aktif dihitung ulang saat diajukan).
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  status: { type: Object, required: true },
  semester: { type: Object, required: true },
})
const emit = defineEmits(['subscribed', 'failed'])

// null = jumlah siswa tidak dapat dibaca (mis. tanpa hak lihat Siswa).
const students = ref(null)
const loading = ref(false)
const saving = ref(false)
const errors = ref([])

const name = computed(() => productLabel(props.status.product))
const bill = computed(() => subscriptionBill(props.status.plan, students.value))

watch(
  visible,
  async (open) => {
    if (!open) return
    errors.value = []
    students.value = null
    if (!isPerStudent(props.status.plan)) return
    loading.value = true
    students.value = await countActiveStudents().catch(() => null)
    loading.value = false
  },
  { immediate: true },
)

async function save() {
  saving.value = true
  errors.value = []
  try {
    const result = await requestSubscription({
      product: props.status.product,
      semesterId: props.semester.id,
    })
    visible.value = false
    emit('subscribed', result)
  } catch (error) {
    const details = Object.values(error.fieldErrors ?? {})
    errors.value = details.length ? details : [error.message]
    emit('failed', error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="`Berlangganan ${name}`"
    :style="{ width: 'min(32rem, calc(100vw - 2rem))' }"
    :closable="!saving"
    modal
  >
    <div class="form-stack">
      <dl class="detail-list" data-testid="subscribe-bill">
        <dt>Semester</dt>
        <dd data-testid="subscribe-semester">
          {{ semester.label }}
          <div class="text-muted">
            {{ formatDate(semester.startDate) }} – {{ formatDate(semester.endDate) }}
          </div>
        </dd>
        <dt>{{ bill.perStudent ? 'Siswa aktif' : 'Jumlah' }}</dt>
        <dd data-testid="subscribe-quantity">
          <template v-if="loading">Menghitung…</template>
          <template v-else-if="bill.quantity === null">Dihitung saat diajukan</template>
          <template v-else-if="bill.perStudent">{{ formatNumber(bill.students) }} siswa</template>
          <template v-else>1 sekolah</template>
        </dd>
        <dt>{{ bill.perStudent ? 'Harga per siswa' : 'Harga per semester' }}</dt>
        <dd data-testid="subscribe-price">{{ formatRupiah(bill.price) }}</dd>
        <template v-if="bill.total !== null">
          <dt><strong>Total tagihan</strong></dt>
          <dd data-testid="subscribe-total">
            {{ formatNumber(bill.quantity) }} × {{ formatRupiah(bill.price) }} =
            <strong>{{ formatRupiah(bill.total) }}</strong>
          </dd>
        </template>
      </dl>

      <Message
        v-if="bill.minimumApplied"
        severity="warn"
        :closable="false"
        data-testid="subscribe-minimum"
      >
        Paket ini ditagih untuk minimal {{ formatNumber(bill.minimum) }} siswa.
      </Message>
      <Message
        v-if="!loading && bill.quantity === null"
        severity="warn"
        :closable="false"
        data-testid="subscribe-unknown"
      >
        Jumlah siswa aktif tidak dapat dibaca sekarang. Total akan tercantum di invoice<template
          v-if="bill.minimum"
        >
          (minimal {{ formatNumber(bill.minimum) }} siswa)</template
        >.
      </Message>
      <Message severity="info" :closable="false">
        Invoice langsung diterbitkan. Produk {{ name }} aktif setelah pembayaran dikonfirmasi oleh
        tim Mulang.id.
      </Message>
      <Message v-for="text in errors" :key="text" severity="error" :closable="false">{{
        text
      }}</Message>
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
          label="Terbitkan invoice"
          icon="pi pi-check"
          data-testid="subscribe-confirm"
          :loading="saving"
          :disabled="loading"
          @click="save"
        />
      </div>
    </template>
  </Dialog>
</template>
