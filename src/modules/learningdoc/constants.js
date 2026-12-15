import { PRODUCT_ADMIN } from '@/modules/billing'

export const PRODUCT = PRODUCT_ADMIN

// Kode menu backend (migrasi 000050) = dasar hak akses.
export const MENU_TYPES = 'learning_doc_types'
export const MENU_MINE = 'my_learning_docs'
export const MENU_REVIEW = 'learning_doc_review'
export const MENU_RECAP = 'learning_doc_recap'

/** Satuan kewajiban sebuah jenis perangkat. */
export const SCOPES = [
  { value: 'subject', label: 'Per tingkat', hint: 'satu dokumen per guru, mapel, dan tingkat' },
  { value: 'class', label: 'Per kelas', hint: 'satu dokumen per guru, mapel, dan kelas' },
]
export const scopeLabel = (scope) => SCOPES.find((s) => s.value === scope)?.label ?? scope

/** Isi preset ada di backend (learningdoc.Presets); di sini hanya untuk ditampilkan. */
export const PRESETS = [
  {
    value: 'merdeka',
    label: 'Kurikulum Merdeka',
    types: 'Modul Ajar, ATP, Program Tahunan, Program Semester, KKTP/Asesmen',
  },
  {
    value: 'k13',
    label: 'K13',
    types: 'RPP, Silabus, Program Tahunan, Program Semester, KKM',
  },
]

export const PENDING = 'pending'
export const SUBMITTED = 'submitted'
export const REVISION = 'revision'
export const APPROVED = 'approved'

/** Urutan = urutan ringkasan dan grafik. Teks dan ikon selalu menyertai warna. */
export const DOC_STATUSES = [
  {
    value: PENDING,
    label: 'Belum diajukan',
    icon: 'pi pi-circle',
    severity: 'secondary',
    color: '#94a3b8',
  },
  {
    value: REVISION,
    label: 'Perlu revisi',
    icon: 'pi pi-pencil',
    severity: 'warn',
    color: '#f59e0b',
  },
  {
    value: SUBMITTED,
    label: 'Menunggu verifikasi',
    icon: 'pi pi-clock',
    severity: 'info',
    color: '#3b82f6',
  },
  {
    value: APPROVED,
    label: 'Diterima',
    icon: 'pi pi-check-circle',
    severity: 'success',
    color: '#10b981',
  },
]
export const statusInfo = (status) => DOC_STATUSES.find((s) => s.value === status)

export const ACTION_LABELS = {
  upload: 'Berkas diunggah',
  remove: 'Berkas dihapus',
  submit: 'Diajukan',
  approve: 'Diterima',
  revision: 'Diminta revisi',
  reopen: 'Dibuka ulang',
}

// Batas bawaan backend (LEARNING_DOC_MAX_FILE_MB, LEARNING_DOC_MAX_FILES). API tidak mengirim
// batasnya; bila server memakai batas lebih kecil, pesan dari server yang tampil.
export const MAX_FILE_MB = 10
export const MAX_FILES = 10
export const MAX_NOTE = 2000

/** Ekstensi yang diterima backend → tipe MIME (untuk pemilih berkas di ponsel). */
export const FILE_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}
export const FILE_ACCEPT = [
  ...Object.keys(FILE_TYPES).map((ext) => `.${ext}`),
  ...new Set(Object.values(FILE_TYPES)),
].join(',')
