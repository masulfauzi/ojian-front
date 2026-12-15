// Mengubah `changes` audit log menjadi baris yang bisa dibaca. Backend menyimpan salah satu dari:
// - { before, after } berisi field yang berubah (audit.Diff), kadang dengan keterangan lain;
// - ringkasan datar, dengan pasangan <nama>_before / <nama>_after untuk perubahan status.
import { isISODate } from '@/shared/utils/date'
import { formatDate, formatNumber, formatRupiah } from '@/shared/utils/format'
import { formatZoned } from '@/shared/utils/zonedTime'
import { productLabel } from '@/modules/billing'

const LABELS = {
  account_holder: 'Atas nama',
  account_number: 'Nomor rekening',
  amount: 'Jumlah',
  attempts: 'Pengerjaan dinilai ulang',
  auto_score: 'Nilai otomatis',
  automatic: 'Otomatis',
  bank_name: 'Nama bank',
  class_id: 'ID kelas',
  code: 'Kode',
  confirmation_contact: 'Kontak konfirmasi',
  confirmation_email: 'Email konfirmasi',
  description: 'Keterangan',
  doc_type_id: 'ID jenis perangkat',
  ends_at: 'Selesai',
  exam_event_id: 'ID event ujian',
  exam_question_id: 'ID soal ujian',
  expires_at: 'Berlaku sampai',
  from_version_id: 'Dari versi soal',
  hours_per_week: 'JP per minggu',
  impersonator_user_id: 'ID pengguna platform',
  invoice_id: 'ID invoice',
  invoice_number: 'Nomor invoice',
  is_active: 'Aktif',
  kind: 'Jenis invoice',
  limits: 'Aturan kuantitas',
  manual_score: 'Nilai guru',
  max_score: 'Nilai maksimal',
  method: 'Jenis permintaan',
  name: 'Nama',
  note: 'Catatan',
  notes: 'Catatan',
  number: 'Nomor',
  paid_at: 'Waktu bayar',
  paid_participants: 'Peserta dibayar',
  participants: 'Peserta',
  path: 'Alamat',
  price: 'Harga',
  price_per_participant: 'Harga per peserta',
  product: 'Produk',
  provider: 'Penyedia',
  provider_ref: 'Nomor bukti',
  reason: 'Alasan',
  ref_id: 'ID terkait',
  role: 'Peran',
  role_ids: 'Role',
  rubric: 'Memakai rubrik',
  schedule_id: 'ID jadwal',
  semester_id: 'ID semester',
  source: 'Sumber',
  starts_at: 'Mulai',
  status: 'Status',
  student_id: 'ID siswa',
  subject_id: 'ID mata pelajaran',
  teacher_id: 'ID guru',
  title: 'Judul',
  to_version_id: 'Ke versi soal',
  trial: 'Jatah uji coba',
  user_id: 'ID pengguna',
  user_name: 'Admin sekolah',
  valid_from: 'Berlaku mulai',
  valid_until: 'Berakhir',
  version: 'Versi',
  voided_invoices: 'Invoice ikut dibatalkan',
}

const VALUES = {
  kind: {
    subscription: 'Langganan semester',
    exam_event: 'Event ujian',
    exam_event_addon: 'Peserta tambahan ujian',
  },
  method: { POST: 'Tambah/proses', PUT: 'Ubah', PATCH: 'Ubah', DELETE: 'Hapus' },
  provider: { manual: 'Manual (transfer bank)' },
  quantity: {
    flat: 'tetap per sekolah',
    active_students: 'per siswa aktif',
    participants: 'per peserta ujian',
  },
  role: { main: 'Guru utama', team: 'Tim' },
  source: { payment: 'Berbayar', manual: 'Pemberian manual', trial: 'Uji coba' },
  status: {
    draft: 'Draf',
    awaiting_payment: 'Menunggu pembayaran',
    pending: 'Menunggu pembayaran',
    active: 'Aktif',
    closed: 'Selesai',
    expired: 'Berakhir',
    cancelled: 'Dibatalkan',
    published: 'Terbit',
    in_progress: 'Sedang dikerjakan',
    submitted: 'Diajukan',
    approved: 'Diterima',
    revision: 'Perlu revisi',
  },
}
// Arti status yang berbeda dari daftar di atas untuk entitas tertentu.
const STATUS_BY_ENTITY = {
  attempt: { submitted: 'Dikumpulkan', voided: 'Dibatalkan' },
  learning_doc_submission: { pending: 'Belum diajukan', submitted: 'Menunggu diperiksa' },
}
const MONEY = new Set(['amount', 'price', 'price_per_participant'])
const PERMISSIONS = { v: 'Lihat', c: 'Tambah', u: 'Ubah', d: 'Hapus' }
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/

export const EMPTY = '(kosong)'
export const NOT_RECORDED = '(tidak dicatat)'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key)

/** Hak akses backend "vcud" → "Lihat, Tambah, Ubah, Hapus". */
const permissionText = (value) =>
  value ? [...value].map((c) => PERMISSIONS[c] ?? c).join(', ') : 'Tidak ada hak'

function limitsText({ quantity, min_quantity: min }) {
  const text = VALUES.quantity[quantity] ?? quantity
  return min ? `${text}, minimal ${formatNumber(min)}` : text
}

/** `names`: { roles: { id: nama } } untuk ID yang bisa ditampilkan sebagai nama. */
export function formatValue(key, value, names = {}) {
  if (value === null || value === undefined || value === '') return EMPTY
  if (key === 'role_ids' && Array.isArray(value)) {
    if (!value.length) return EMPTY
    // Backend menandai role bawaan dengan "*".
    return value
      .map((raw) => {
        const id = raw.replace(/\*$/, '')
        return `${names.roles?.[id] ?? id}${raw.endsWith('*') ? ' (bawaan)' : ''}`
      })
      .join(', ')
  }
  if (Array.isArray(value)) return value.map((v) => formatValue(key, v, names)).join(', ') || EMPTY
  if (key === 'limits' && isObject(value)) return limitsText(value)
  if (isObject(value))
    return Object.entries(value)
      .map(([k, v]) => `${labelOf(k)}: ${formatValue(k, v, names)}`)
      .join('; ')
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
  if (typeof value === 'number')
    return MONEY.has(key) ? formatRupiah(value) : formatNumber(value, { maximumFractionDigits: 2 })
  if (key === 'product') return productLabel(value)
  if (key === 'status' && STATUS_BY_ENTITY[names.entity]?.[value])
    return STATUS_BY_ENTITY[names.entity][value]
  if (VALUES[key]?.[value]) return VALUES[key][value]
  if (ISO_TIME.test(value)) return formatZoned(value)
  return isISODate(value) ? formatDate(value) : String(value)
}

export const labelOf = (key) => LABELS[key] ?? key.replaceAll('_', ' ')

/**
 * `{ diff: [{ key, label, before, after }], facts: [{ key, label, value }] }` untuk satu entri.
 * `known`: { roles: { id: nama }, menus: { kode: nama } }.
 */
export function describeChanges(log, known = {}) {
  const names = { ...known, entity: log.entityType }
  const changes = isObject(log.changes) ? log.changes : {}
  const diff = []
  const facts = []
  const permissions = log.action === 'role.permissions_update'

  const side = (object, key) => {
    // Hak akses: menu yang tidak ada berarti tanpa hak, bukan data yang hilang.
    if (permissions) return permissionText(object[key])
    return has(object, key) ? formatValue(key, object[key], names) : NOT_RECORDED
  }
  const paired = isObject(changes.before) || isObject(changes.after)
  if (paired) {
    const before = isObject(changes.before) ? changes.before : {}
    const after = isObject(changes.after) ? changes.after : {}
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)]))
      diff.push({
        key,
        label: permissions ? (names.menus?.[key] ?? key) : labelOf(key),
        before: side(before, key),
        after: side(after, key),
      })
  }

  for (const [key, value] of Object.entries(changes)) {
    if (paired && (key === 'before' || key === 'after')) continue
    const [, base, which] = /^(.+)_(before|after)$/.exec(key) ?? []
    if (base && has(changes, `${base}_before`) && has(changes, `${base}_after`)) {
      if (which === 'before')
        diff.push({
          key: base,
          label: labelOf(base),
          before: formatValue(base, value, names),
          after: formatValue(base, changes[`${base}_after`], names),
        })
      continue
    }
    facts.push({
      key,
      label: base
        ? `${labelOf(base)} ${which === 'before' ? 'sebelumnya' : 'sesudahnya'}`
        : labelOf(key),
      value: formatValue(base ?? key, value, names),
    })
  }
  return { diff, facts }
}

/** Satu baris ringkas untuk daftar: nomor/nama yang terkena, atau field yang berubah. */
export function summarize(log) {
  const changes = isObject(log.changes) ? log.changes : {}
  if (changes.method) return `${formatValue('method', changes.method)}: ${changes.path}`
  const subject = changes.number ?? changes.name ?? changes.title ?? changes.user_name
  if (subject) return changes.reason ? `${subject}: ${changes.reason}` : String(subject)
  if (changes.product)
    return [productLabel(changes.product), changes.reason || changes.notes]
      .filter(Boolean)
      .join(': ')
  const { diff } = describeChanges(log)
  if (!diff.length) return changes.reason || changes.note || '-'
  const shown = diff.slice(0, 3).map((row) => row.label)
  const more = diff.length - shown.length
  return `Berubah: ${shown.join(', ')}${more > 0 ? ` dan ${more} lainnya` : ''}`
}
