// Pilihan dan label event ujian (nilai sama dengan enum backend internal/modules/examevent).

export const EVENT_MENU_CODE = 'exam_events'

/** Jenis event. Berbeda dengan kategori jadwal (main | makeup | remedial). */
export const EVENT_CATEGORIES = [
  { value: 'midterm', label: 'Penilaian tengah semester' },
  { value: 'final', label: 'Penilaian akhir semester' },
  { value: 'school_exam', label: 'Ujian sekolah' },
  { value: 'tryout', label: 'Try out' },
  { value: 'other', label: 'Lainnya' },
]

export const STATUS_DRAFT = 'draft'
export const STATUS_AWAITING_PAYMENT = 'awaiting_payment'
export const STATUS_ACTIVE = 'active'
export const STATUS_CLOSED = 'closed'
export const STATUS_CANCELLED = 'cancelled'

export const EVENT_STATUSES = [
  { value: STATUS_DRAFT, label: 'Draf', severity: 'secondary', icon: 'pi pi-file-edit' },
  {
    value: STATUS_AWAITING_PAYMENT,
    label: 'Menunggu Pembayaran',
    severity: 'warn',
    icon: 'pi pi-wallet',
  },
  { value: STATUS_ACTIVE, label: 'Aktif', severity: 'success', icon: 'pi pi-check-circle' },
  { value: STATUS_CLOSED, label: 'Selesai', severity: 'info', icon: 'pi pi-lock' },
  { value: STATUS_CANCELLED, label: 'Dibatalkan', severity: 'danger', icon: 'pi pi-ban' },
]

export const STUDENT_SOURCES = {
  snapshot: 'Saat diajukan',
  addition: 'Tambahan',
  legacy: 'Data lama',
}

/** Rentang event maksimal, dihitung inklusif (tanggal mulai dan selesai ikut dihitung). */
export const MAX_EVENT_DAYS = 31

/** Batas siswa per permintaan peserta tambahan (backend: max=500). */
export const MAX_ADDON_STUDENTS = 500

const find = (list, value) => list.find((item) => item.value === value)

export const eventCategoryLabel = (value) => find(EVENT_CATEGORIES, value)?.label ?? value ?? '-'
export const eventStatusOf = (value) =>
  find(EVENT_STATUSES, value) ?? { value, label: value, severity: 'secondary' }
