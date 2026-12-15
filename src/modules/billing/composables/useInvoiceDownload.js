import { ref } from 'vue'
import { useNotify } from '@/shared/composables/useNotify'
import { downloadBlob } from '@/shared/utils/download'
import { downloadInvoicePdf } from '../api/billing.api'

/** Unduh PDF invoice; `downloadingId` untuk status tombol. */
export function useInvoiceDownload() {
  const notify = useNotify()
  const downloadingId = ref(null)

  async function download(invoice) {
    if (downloadingId.value) return
    downloadingId.value = invoice.id
    try {
      const { blob, filename } = await downloadInvoicePdf(invoice)
      downloadBlob(blob, filename)
    } catch (error) {
      notify.error(error)
    } finally {
      downloadingId.value = null
    }
  }

  return { download, downloadingId }
}
