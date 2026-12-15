// Kode error domain dari backend (field `code` pada body error) dan cara menampilkannya.
// Pesan yang ditampilkan SELALU pesan berbahasa Indonesia dari backend; di sini hanya judul
// (summary), tingkat (severity), dan apakah ditangani terpusat (toast global + tautan aksi).
import { pushNotice } from '../utils/notices'

export const PRODUCT_INACTIVE = 'PRODUCT_INACTIVE'
export const IMPERSONATION_FORBIDDEN = 'IMPERSONATION_FORBIDDEN'
export const EXAM_EVENT_NOT_ACTIVE = 'EXAM_EVENT_NOT_ACTIVE'
export const PARTICIPANT_NOT_REGISTERED = 'PARTICIPANT_NOT_REGISTERED'
export const ALLOCATION_EXCEEDED = 'ALLOCATION_EXCEEDED'
export const LEARNING_DOC_SELF_REVIEW = 'LEARNING_DOC_SELF_REVIEW'
export const ROLE_NOT_ACTIVE = 'ROLE_NOT_ACTIVE'

/** Halaman Langganan & Tagihan (modul billing, fase F2). */
export const BILLING_PATH = '/billing'

/**
 * - `summary`: judul toast.
 * - `severity`: success | info | warn | error.
 * - `global`: ditampilkan terpusat oleh interceptor http (view tidak perlu menampilkan lagi).
 * - `action`: tombol pada toast global { label, to }.
 */
const CODE_INFO = {
  [PRODUCT_INACTIVE]: {
    summary: 'Produk belum aktif',
    severity: 'warn',
    global: true,
    action: { label: 'Aktifkan di Langganan & Tagihan', to: BILLING_PATH },
  },
  [IMPERSONATION_FORBIDDEN]: {
    summary: 'Tidak diizinkan selama impersonasi',
    severity: 'warn',
    global: true,
  },
  [EXAM_EVENT_NOT_ACTIVE]: { summary: 'Event ujian tidak aktif', severity: 'warn' },
  [PARTICIPANT_NOT_REGISTERED]: { summary: 'Peserta belum terdaftar', severity: 'warn' },
  [ALLOCATION_EXCEEDED]: { summary: 'Melebihi alokasi JP', severity: 'warn' },
  MAIN_TEACHER_EXISTS: { summary: 'Guru utama sudah ada', severity: 'warn' },
  ASSIGNMENT_EXISTS: { summary: 'Penugasan sudah ada', severity: 'warn' },
  NOT_A_TEACHER: { summary: 'Bukan guru aktif', severity: 'warn' },
  DUTY_EXISTS: { summary: 'Tugas tambahan sudah ada', severity: 'warn' },
  IN_USE: { summary: 'Masih dipakai', severity: 'warn' },
  NO_ACTIVE_SEMESTER: { summary: 'Belum ada semester aktif', severity: 'warn' },
  JOURNAL_LOCKED: { summary: 'Jurnal terkunci', severity: 'warn' },
  LEARNING_DOC_LOCKED: { summary: 'Perangkat terkunci', severity: 'warn' },
  LEARNING_DOC_STATUS_INVALID: { summary: 'Status perangkat sudah berubah', severity: 'warn' },
  [LEARNING_DOC_SELF_REVIEW]: { summary: 'Perangkat Anda sendiri', severity: 'warn' },
  LEARNING_DOC_EMPTY: { summary: 'Belum ada berkas', severity: 'warn' },
  LEARNING_DOC_NOT_REQUIRED: { summary: 'Bukan kewajiban Anda', severity: 'warn' },
  LEARNING_DOC_TOO_MANY_FILES: { summary: 'Terlalu banyak berkas', severity: 'warn' },
  UNSUPPORTED_FILE_TYPE: { summary: 'Jenis berkas tidak didukung', severity: 'warn' },
  FILE_TOO_LARGE: { summary: 'Berkas terlalu besar', severity: 'warn' },
  RATE_LIMITED: { summary: 'Terlalu banyak permintaan', severity: 'warn' },
}

/** Info tampilan untuk kode error backend, atau null bila kode tidak dikenal. */
export function errorCodeInfo(code) {
  return (code && CODE_INFO[code]) || null
}

/** Judul toast untuk error: dari kode bila dikenal, selain itu `fallback`. */
export function errorSummary(error, fallback = 'Gagal') {
  return errorCodeInfo(error?.code)?.summary ?? fallback
}

// Jeda agar beberapa request yang gagal dengan kode sama (mis. tombol diklik berulang)
// tidak menumpuk toast yang sama.
const DEDUPE_MS = 3000
const lastShown = new Map()

/** Untuk test. */
export function resetErrorNotices() {
  lastShown.clear()
}

/**
 * Dipanggil interceptor http untuk setiap ApiError. Kode `global` ditampilkan sebagai toast
 * terpusat dan error ditandai `notified = true` sehingga `useNotify().error(err)` di view tidak
 * menampilkannya dua kali. Error lain dibiarkan untuk ditangani view (mis. useServerErrors).
 *
 * @returns {boolean} true bila error ditangani terpusat.
 */
export function reportApiError(error, { silent = false } = {}) {
  const info = errorCodeInfo(error?.code)
  if (!info?.global || silent) return false
  error.notified = true

  const key = `${error.code}:${error.message}`
  const now = Date.now()
  if (now - (lastShown.get(key) ?? 0) < DEDUPE_MS) return true
  lastShown.set(key, now)

  pushNotice({
    code: error.code,
    severity: info.severity,
    summary: info.summary,
    detail: error.message,
    action: info.action ?? null,
  })
  return true
}
