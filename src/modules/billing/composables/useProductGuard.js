import { computed, toValue } from 'vue'
import { useProductStore } from '../stores/product.store'
import { productLabel } from '../constants'

/** Pesan read-only untuk produk tidak aktif (sejalan dengan pesan backend PRODUCT_INACTIVE). */
export const inactiveReason = (product) =>
  `Produk ${productLabel(product)} belum aktif atau masa langganan sudah habis; data hanya dapat dilihat.`

/**
 * Status produk untuk halaman/komponen: menonaktifkan tombol tulis bila produk tidak aktif.
 *
 *   const { canWrite, reason } = useProductGuard('learning')
 *   <Button :disabled="!canWrite" v-tooltip="reason" ... />
 *
 * `product` boleh string, ref, atau getter. Selama status belum dimuat, produk dianggap aktif
 * (backend tetap menolak tulis dengan PRODUCT_INACTIVE).
 *
 * @returns {{ active: import('vue').ComputedRef<boolean>, canWrite: import('vue').ComputedRef<boolean>, reason: import('vue').ComputedRef<string|null>, state: import('vue').ComputedRef<string|null> }}
 */
export function useProductGuard(product) {
  const store = useProductStore()
  const current = computed(() => store.status(toValue(product)))

  const active = computed(() => current.value.active)
  const canWrite = computed(() => active.value)
  const reason = computed(() => (active.value ? null : inactiveReason(toValue(product))))
  const state = computed(() => current.value.state)

  return { active, canWrite, reason, state }
}
