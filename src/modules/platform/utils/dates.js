import { wallClock } from '@/shared/utils/zonedTime'

const pad = (n) => String(n).padStart(2, '0')

/**
 * Tanggal 'YYYY-MM-DD' di zona waktu `tz`. Konsol platform mengirim waktu dalam WIB, sehingga awal
 * semester sekolah WITA/WIT jatuh sehari lebih awal bila tidak dikonversi. `shiftMs` -1 untuk batas
 * akhir yang eksklusif.
 */
export function dateIn(iso, tz, shiftMs = 0) {
  const ms = Date.parse(iso ?? '')
  if (Number.isNaN(ms)) return null
  const { year, month, day } = wallClock(ms + shiftMs, tz)
  return `${year}-${pad(month)}-${pad(day)}`
}
