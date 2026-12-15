<script setup>
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { useProductGuard } from '../composables/useProductGuard'
import { BILLING_PATH } from '../constants'

/** Pemberitahuan read-only di halaman milik produk yang belum aktif. */
const props = defineProps({
  /** core | admin | learning | exam */
  product: { type: String, required: true },
  /** Tampilkan tombol ke halaman Langganan & Tagihan (hanya untuk yang berhak membukanya). */
  showAction: { type: Boolean, default: true },
})

const router = useRouter()
const { active, reason } = useProductGuard(() => props.product)
</script>

<template>
  <Message
    v-if="!active"
    severity="warn"
    class="app-banner product-locked-banner"
    data-testid="product-locked-banner"
  >
    <div class="app-banner__body">
      <span><i class="pi pi-lock" aria-hidden="true" /> {{ reason }}</span>
      <span v-if="!showAction" class="app-banner__hint"
        >Hubungi admin sekolah untuk mengaktifkan.</span
      >
      <Button
        v-if="showAction"
        label="Aktifkan"
        icon="pi pi-wallet"
        size="small"
        data-testid="product-activate"
        @click="router.push(BILLING_PATH)"
      />
    </div>
  </Message>
</template>
