import { fromISODate } from './date'

const LOCALE = 'id-ID'

function toDate(value) {
  if (value === null || value === undefined || value === '') return null
  // Tanggal saja ('YYYY-MM-DD') dibaca sebagai tanggal lokal agar tidak bergeser sehari.
  const date = value instanceof Date ? value : (fromISODate(value) ?? new Date(value))
  return Number.isNaN(date.getTime()) ? null : date
}

/** Contoh: 15 Januari 2025 */
export function formatDate(value, options = { dateStyle: 'long' }) {
  const date = toDate(value)
  return date ? new Intl.DateTimeFormat(LOCALE, options).format(date) : '-'
}

/** Contoh: 15 Jan 2025 15.00 */
export function formatDateTime(value) {
  return formatDate(value, { dateStyle: 'medium', timeStyle: 'short' })
}

/** Contoh: 1.234.567 atau 12,5 */
export function formatNumber(value, options = {}) {
  const number = Number(value)
  return Number.isFinite(number) ? new Intl.NumberFormat(LOCALE, options).format(number) : '-'
}

/** 1030000 → "Rp1.030.000". */
export const formatRupiah = (value) => `Rp${formatNumber(value ?? 0)}`

/** "4,4 KB" / "1,2 MB". */
export function fileSize(bytes) {
  if (!bytes && bytes !== 0) return '-'
  const fmt = (n) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(n)
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${fmt(bytes / 1024)} KB`
  return `${fmt(bytes / (1024 * 1024))} MB`
}
