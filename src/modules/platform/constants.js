// Kode menu dasar hak akses (migrasi backend 000046, 000052, 000054).
export const MENU_DASHBOARD = 'platform_dashboard'
export const MENU_SCHOOLS = 'platform_schools'
export const MENU_CALENDAR = 'platform_exam_calendar'
export const MENU_PLANS = 'platform_plans'
export const MENU_INVOICES = 'platform_invoices'
export const MENU_ENTITLEMENTS = 'platform_entitlements'
export const MENU_PAYMENT = 'platform_payment_settings'
export const MENU_AUDIT = 'platform_audit_logs'

/** Produk berbayar, urut seperti backend. */
export const PAID_PRODUCTS = [
  { value: 'admin', label: 'Administrasi' },
  { value: 'learning', label: 'Pembelajaran' },
  { value: 'exam', label: 'Ujian' },
]

export const TRIAL_OPTIONS = [
  { value: 'active', label: 'Uji coba berjalan' },
  { value: 'expired', label: 'Uji coba berakhir' },
  { value: 'none', label: 'Tanpa uji coba' },
]

export const SCHOOL_SORTS = [
  { value: 'name', label: 'Nama' },
  { value: 'newest', label: 'Terbaru mendaftar' },
  { value: 'last_activity', label: 'Aktivitas terakhir' },
  { value: 'unpaid', label: 'Tagihan terbesar' },
  { value: 'students', label: 'Siswa terbanyak' },
]

export const ENTITLEMENT_STATUSES = [
  { value: 'pending', label: 'Menunggu pembayaran', severity: 'warn' },
  { value: 'active', label: 'Aktif', severity: 'success' },
  { value: 'expired', label: 'Berakhir', severity: 'secondary' },
  { value: 'cancelled', label: 'Dicabut', severity: 'danger' },
]

const SOURCES = { payment: 'Berbayar', manual: 'Pemberian manual', trial: 'Uji coba' }
export const sourceLabel = (source) => SOURCES[source] ?? source

/** Aktif tetapi belum mulai berlaku ditampilkan sebagai "Terjadwal". */
export function entitlementStatusOf({ status, validFrom }, now = Date.now()) {
  if (status === 'active' && Date.parse(validFrom) > now)
    return { value: status, label: 'Terjadwal', severity: 'info' }
  return (
    ENTITLEMENT_STATUSES.find((s) => s.value === status) ?? {
      value: status,
      label: status,
      severity: 'secondary',
    }
  )
}

/** Hanya langganan ini yang dapat dicabut (aturan backend). */
export const canCancelEntitlement = ({ status }) => ['pending', 'active'].includes(status)
