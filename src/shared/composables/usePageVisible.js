import { onBeforeUnmount, onMounted } from 'vue'

/** Jalankan `callback` setiap kali tab peramban kembali terlihat selama komponen terpasang. */
export function usePageVisible(callback) {
  const onChange = () => document.visibilityState === 'visible' && callback()
  onMounted(() => document.addEventListener('visibilitychange', onChange))
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', onChange))
}
