import { formatDate, formatNumber } from '@/shared/utils/format'
import { lastValidDate, ownDate, productLabel } from '@/modules/billing'

/** Zona waktu sekolah dari offset waktu invoice (backend mengirim waktu dalam zona sekolah). */
export const zoneOf = (iso) =>
  ({ '+08:00': 'Asia/Makassar', '+09:00': 'Asia/Jayapura' })[iso?.slice(-6)] ?? 'Asia/Jakarta'

/** Uraian tanpa nama produk bila langganan pada invoice tidak dapat dimuat. */
const subject = (invoice) => invoice.items[0]?.description ?? invoice.number

function subscriptionEffect(invoice, entitlement) {
  if (!entitlement)
    return `Langganan menjadi aktif untuk ${invoice.schoolName}: ${subject(invoice)}.`
  const product = productLabel(entitlement.product)
  const from = formatDate(ownDate(entitlement.validFrom))
  const until = formatDate(lastValidDate(entitlement.validUntil))
  if (Date.parse(entitlement.validUntil) <= Date.now())
    return `Invoice menjadi lunas, tetapi masa langganan ${product} sudah berakhir ${until}, jadi produk tidak menjadi aktif.`
  if (Date.parse(entitlement.validFrom) > Date.now())
    return `Produk ${product} untuk ${invoice.schoolName} akan aktif mulai ${from} sampai ${until}.`
  return `Produk ${product} langsung aktif untuk ${invoice.schoolName}, berlaku ${from} sampai ${until}.`
}

/** Yang terjadi bila invoice ditandai lunas (backend billing.applyPayment). */
export function paidEffect(invoice, entitlement = null) {
  const count = formatNumber(invoice.quantity)
  switch (invoice.kind) {
    case 'subscription':
      return subscriptionEffect(invoice, entitlement)
    case 'exam_event':
      return `Event ujian menjadi aktif dengan ${count} peserta: ${subject(invoice)}. Sekolah dapat membuat dan menjalankan jadwal ujian.`
    case 'exam_event_addon':
      return `${count} siswa ditambahkan sebagai peserta event ujian.`
    default:
      return 'Invoice menjadi lunas.'
  }
}

/** Yang terjadi bila invoice dibatalkan (backend billing.Void). */
export function voidEffect(invoice) {
  switch (invoice.kind) {
    case 'subscription':
      return 'Pengajuan langganan ikut dibatalkan. Sekolah harus mengajukan lagi bila tetap ingin berlangganan.'
    case 'exam_event':
      return 'Event ujian yang menunggu pembayaran ikut dibatalkan dan tidak dapat diaktifkan lagi.'
    case 'exam_event_addon':
      return 'Siswa di invoice ini tidak ditambahkan sebagai peserta. Event ujiannya tetap berjalan.'
    default:
      return ''
  }
}
