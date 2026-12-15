import { ref, shallowRef } from 'vue'

/** Data satu permintaan: hasil permintaan lama tidak menimpa yang lebih baru. */
export function useLoader(fetcher) {
  const data = shallowRef(null)
  const loading = ref(false)
  const error = shallowRef(null)
  let seq = 0

  /** `keep`: data lama tetap tampil selama memuat ulang. */
  async function load({ keep = false } = {}) {
    const current = ++seq
    if (!keep) data.value = null
    loading.value = true
    error.value = null
    try {
      const result = await fetcher()
      if (current === seq) data.value = result
    } catch (cause) {
      if (current === seq) error.value = cause
    } finally {
      if (current === seq) loading.value = false
    }
  }

  function clear() {
    seq += 1
    data.value = null
    error.value = null
    loading.value = false
  }

  return { data, loading, error, load, clear }
}
