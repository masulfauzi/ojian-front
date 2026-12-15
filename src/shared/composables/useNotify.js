import { useToast } from 'primevue/usetoast'
import { errorCodeInfo } from '@/shared/api/errorCodes'

const LIFE = 4000

/**
 * Toast sukses/error/info. `error()` menerima string atau objek error (ApiError).
 *
 * Error dengan kode yang sudah ditampilkan terpusat oleh interceptor http (`notified`, mis.
 * PRODUCT_INACTIVE) tidak ditampilkan lagi. Untuk kode domain yang dikenal (mis.
 * EXAM_EVENT_NOT_ACTIVE), judul toast diambil dari kode bila `summary` tidak diberikan;
 * isinya tetap pesan dari backend.
 */
export function useNotify() {
  const toast = useToast()

  const show = (severity, summary, detail) => toast.add({ severity, summary, detail, life: LIFE })

  return {
    success: (detail, summary = 'Berhasil') => show('success', summary, detail),
    info: (detail, summary = 'Info') => show('info', summary, detail),
    warn: (detail, summary = 'Perhatian') => show('warn', summary, detail),
    error: (errorOrMessage, summary) => {
      if (typeof errorOrMessage === 'string') {
        show('error', summary ?? 'Gagal', errorOrMessage)
        return
      }
      if (errorOrMessage?.notified) return
      const info = errorCodeInfo(errorOrMessage?.code)
      show(
        info?.severity ?? 'error',
        summary ?? info?.summary ?? 'Gagal',
        errorOrMessage?.message || 'Terjadi kesalahan',
      )
    },
  }
}
