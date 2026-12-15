<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Tag from 'primevue/tag'
import { formatDate, formatNumber, formatRupiah } from '@/shared/utils/format'
import { daysUntil } from '../stores/product.store'
import {
  EXPIRING_DAYS,
  PRODUCT_ADMIN,
  PRODUCT_EXAM,
  PRODUCT_LEARNING,
  STATE_ACTIVE,
  STATE_EXPIRED,
  STATE_GRACE,
  STATE_INFO,
  STATE_NONE,
  STATE_TRIAL,
  productLabel,
} from '../constants'
import { isPerStudent, lastValidDate } from '../utils/subscription'

/** Kartu status satu produk. Produk semester bisa diajukan langganannya; ujian ditagih per event. */
const props = defineProps({
  /** ProductStatusResponse (lihat `toProductStatus`). */
  status: { type: Object, required: true },
  /** Semester aktif sekolah, null bila belum ada. */
  semester: { type: Object, default: null },
  /** Langganan aktif untuk semester aktif (lihat `semesterEntitlement`). */
  subscription: { type: Object, default: null },
  /** Boleh mengajukan langganan (pengguna sekolah dengan hak create). */
  canSubscribe: { type: Boolean, default: false },
  /** Boleh membuka halaman event ujian. */
  canOpenEvents: { type: Boolean, default: false },
  /** Query tambahan untuk tautan (school_id bagi pengguna platform). */
  linkQuery: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['subscribe'])

const router = useRouter()

const DESCRIPTIONS = {
  [PRODUCT_ADMIN]: 'Pembagian jam mengajar dan perangkat pembelajaran.',
  [PRODUCT_LEARNING]: 'Presensi, izin, jadwal mengajar, dan jurnal.',
  [PRODUCT_EXAM]: 'Ujian ditagih per event sesuai jumlah peserta, tanpa langganan.',
}
const ICONS = {
  [PRODUCT_ADMIN]: 'pi pi-briefcase',
  [PRODUCT_LEARNING]: 'pi pi-book',
  [PRODUCT_EXAM]: 'pi pi-file-edit',
}

const isExam = computed(() => props.status.product === PRODUCT_EXAM)
const info = computed(() => STATE_INFO[props.status.state] ?? { label: '-', severity: 'secondary' })

const remaining = (until) => {
  const days = daysUntil(until)
  return days === null ? '' : `sisa ${formatNumber(days)} hari`
}

const validity = computed(() => {
  const s = props.status
  // `current.validUntil` memakai zona waktu sekolah, `validUntil` tidak selalu.
  const until = s.current?.validUntil ?? s.validUntil
  switch (s.state) {
    case STATE_ACTIVE: {
      if (!until) return 'Langganan aktif.'
      const near = daysUntil(until) <= EXPIRING_DAYS ? ` (${remaining(until)})` : ''
      return `Berlaku sampai ${formatDate(lastValidDate(until))}${near}.`
    }
    case STATE_TRIAL:
      return `Uji coba gratis sampai ${formatDate(lastValidDate(until))} (${remaining(until)}).`
    case STATE_GRACE:
      return `Langganan sebelumnya sudah berakhir. Data masih dapat diubah sampai ${formatDate(
        lastValidDate(s.graceUntil),
      )} (${remaining(s.graceUntil)}).`
    case STATE_EXPIRED:
      return 'Masa berlaku sudah habis. Data hanya dapat dilihat.'
    case STATE_NONE:
      return 'Belum pernah berlangganan. Data hanya dapat dilihat.'
    default:
      return ''
  }
})

const price = computed(() => {
  const plan = props.status.plan
  if (!plan) return null
  if (isExam.value) return `${formatRupiah(plan.price)} per peserta`
  if (!isPerStudent(plan)) return `${formatRupiah(plan.price)} per semester`
  const min = plan.limits.min_quantity
  return `${formatRupiah(plan.price)} per siswa aktif per semester${
    min ? ` (minimal ${formatNumber(min)} siswa)` : ''
  }`
})

const showSubscribe = computed(
  () => props.canSubscribe && !isExam.value && !props.status.pending && !props.subscription,
)
// Alasan tombol langganan tidak dapat dipakai.
const blocked = computed(() => {
  if (!props.status.plan) return 'Belum ada paket untuk produk ini. Hubungi tim Mulang.id.'
  if (!props.semester) return 'Aktifkan semester terlebih dahulu di Tahun Pelajaran & Semester.'
  return null
})

const openInvoice = () =>
  router.push({
    name: 'invoice-detail',
    params: { id: props.status.pending.invoiceId },
    query: props.linkQuery,
  })
</script>

<template>
  <Card class="product-card" :data-testid="`product-card-${status.product}`">
    <template #title>
      <div class="product-card__head">
        <span
          ><i :class="ICONS[status.product]" aria-hidden="true" />
          {{ productLabel(status.product) }}</span
        >
        <Tag :value="info.label" :severity="info.severity" data-testid="product-state" />
      </div>
    </template>
    <template #content>
      <div class="product-card__body">
        <p class="text-muted">{{ DESCRIPTIONS[status.product] }}</p>
        <p v-if="validity" data-testid="product-validity">
          {{ validity }}
          <span v-if="status.current?.semesterLabel" class="text-muted"
            >Semester {{ status.current.semesterLabel }}.</span
          >
        </p>
        <p v-if="isExam && status.examTrialAvailable" data-testid="product-exam-trial">
          Tersedia 1 event gratis untuk maksimal
          {{ formatNumber(status.examTrialMaxParticipants) }} peserta.
        </p>
        <p v-if="price" data-testid="product-price">
          <strong>{{ price }}</strong>
        </p>
        <p v-if="subscription && status.state === STATE_TRIAL" data-testid="product-subscription">
          <i class="pi pi-check-circle" aria-hidden="true" /> Langganan semester
          {{ subscription.semesterLabel }} sudah aktif sampai
          {{ formatDate(lastValidDate(subscription.validUntil)) }}.
        </p>
        <p v-if="status.pending" data-testid="product-pending">
          <i class="pi pi-clock" aria-hidden="true" /> Langganan
          {{ status.pending.semesterLabel ? `semester ${status.pending.semesterLabel}` : '' }}
          menunggu pembayaran.
        </p>
        <small v-if="showSubscribe && blocked" class="text-muted" data-testid="product-blocked">{{
          blocked
        }}</small>
      </div>
    </template>
    <template #footer>
      <div class="product-card__actions">
        <Button
          v-if="status.pending?.invoiceId"
          label="Lihat invoice"
          icon="pi pi-receipt"
          outlined
          data-testid="product-invoice"
          @click="openInvoice"
        />
        <Button
          v-if="showSubscribe"
          label="Berlangganan semester ini"
          icon="pi pi-wallet"
          data-testid="product-subscribe"
          :disabled="Boolean(blocked)"
          @click="emit('subscribe')"
        />
        <Button
          v-if="isExam && canOpenEvents"
          label="Buka event ujian"
          icon="pi pi-calendar"
          outlined
          data-testid="product-events"
          @click="router.push({ name: 'exam-events', query: linkQuery })"
        />
      </div>
    </template>
  </Card>
</template>
