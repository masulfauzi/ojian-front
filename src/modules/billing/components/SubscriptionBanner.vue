<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { formatDate } from '@/shared/utils/format'
import { useProductStore } from '../stores/product.store'
import { BILLING_PATH, productLabel } from '../constants'
import { lastValidDate } from '../utils/subscription'

/**
 * Banner trial (sisa hari), langganan hampir habis (≤ 14 hari), dan masa tenggang. Dapat ditutup
 * per sesi peramban (sessionStorage); muncul lagi bila isi pemberitahuan berubah.
 */
const props = defineProps({
  showAction: { type: Boolean, default: true },
})

const DISMISS_KEY = 'mulang:subscription-banner-dismissed'

const store = useProductStore()
const router = useRouter()

function readDismissed() {
  try {
    return window.sessionStorage.getItem(DISMISS_KEY)
  } catch {
    return null
  }
}

const dismissed = ref(readDismissed())

const signature = computed(() =>
  store.notices.map((n) => `${n.product}:${n.kind}:${n.until}:${n.hasPending}`).join('|'),
)

function describe(notice) {
  const name = productLabel(notice.product)
  // Tanggal dan sisa hari sama dengan kartu langganan: hari terakhir berlaku di zona sekolah.
  const until = `${formatDate(lastValidDate(notice.until))} (sisa ${notice.daysLeft} hari)`
  let text
  if (notice.kind === 'trial') text = `Masa uji coba ${name} berlaku sampai ${until}.`
  else if (notice.kind === 'grace')
    text = `Masa tenggang ${name} berlaku sampai ${until}. Perpanjang langganan agar tidak menjadi read-only.`
  else text = `Langganan ${name} berlaku sampai ${until}.`
  if (notice.hasPending) text += ' Pengajuan langganan menunggu pembayaran.'
  return text
}

const lines = computed(() => store.notices.map(describe))
const visible = computed(() => lines.value.length > 0 && dismissed.value !== signature.value)
const severity = computed(() =>
  store.notices.some((n) => n.kind !== 'trial' && n.daysLeft <= 3) ? 'warn' : 'info',
)

function dismiss() {
  dismissed.value = signature.value
  try {
    window.sessionStorage.setItem(DISMISS_KEY, signature.value)
  } catch {
    // Diabaikan: banner tetap tertutup selama halaman tidak dimuat ulang.
  }
}
</script>

<template>
  <Message
    v-if="visible"
    :severity="severity"
    class="app-banner subscription-banner"
    data-testid="subscription-banner"
  >
    <div class="app-banner__body">
      <div class="app-banner__lines">
        <span v-for="line in lines" :key="line">{{ line }}</span>
      </div>
      <Button
        v-if="props.showAction"
        label="Lihat langganan"
        size="small"
        outlined
        @click="router.push(BILLING_PATH)"
      />
      <Button
        icon="pi pi-times"
        text
        rounded
        size="small"
        aria-label="Tutup pemberitahuan langganan"
        data-testid="subscription-banner-close"
        @click="dismiss"
      />
    </div>
  </Message>
</template>
