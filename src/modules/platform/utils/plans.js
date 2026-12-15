import { formatNumber, formatRupiah } from '@/shared/utils/format'
import { subscriptionBill } from '@/modules/billing'

export const RULE_FLAT = 'flat'
export const RULE_STUDENTS = 'active_students'
export const RULE_PARTICIPANTS = 'participants'

const RULES = {
  [RULE_FLAT]: {
    label: 'Tetap per sekolah',
    effect:
      'Setiap langganan ditagih satu kali harga per semester, berapa pun jumlah siswa sekolah.',
  },
  [RULE_STUDENTS]: {
    label: 'Per siswa aktif',
    effect:
      'Ditagih sejumlah siswa aktif saat langganan diajukan × harga. Siswa yang masuk sesudahnya tidak menambah tagihan semester itu.',
  },
  [RULE_PARTICIPANTS]: {
    label: 'Per peserta ujian',
    effect:
      'Event ujian ditagih sejumlah peserta saat diajukan × harga. Peserta tambahan ditagih dalam invoice terpisah dengan harga event itu.',
  },
}

/** Aturan yang diterima backend per produk. */
export const rulesFor = (product) =>
  (product === 'exam' ? [RULE_PARTICIPANTS] : [RULE_FLAT, RULE_STUDENTS]).map((value) => ({
    value,
    label: RULES[value].label,
  }))

/** Label dan akibat aturan kuantitas `limits` ({ quantity, min_quantity }). */
export function describeRule(limits = {}) {
  const rule = RULES[limits.quantity] ?? { label: limits.quantity ?? '-', effect: '' }
  const min = limits.quantity === RULE_STUDENTS ? (limits.min_quantity ?? 0) : 0
  return {
    label: min ? `${rule.label}, minimal ${formatNumber(min)}` : rule.label,
    effect: min
      ? `${rule.effect} Sekolah dengan kurang dari ${formatNumber(min)} siswa tetap ditagih untuk ${formatNumber(min)} siswa.`
      : rule.effect,
  }
}

/** Contoh tagihan agar akibat harga dan aturan langsung terlihat. */
export function billExamples({ price, quantity, minQuantity }) {
  if (!Number.isFinite(price)) return []
  const line = (who, count) =>
    `${who}: ${formatNumber(count)} × ${formatRupiah(price)} = ${formatRupiah(count * price)}`
  if (quantity === RULE_PARTICIPANTS) return [line('Event dengan 300 peserta', 300)]
  if (quantity === RULE_FLAT) return [line('Semua sekolah', 1)]
  const min = minQuantity ?? 0
  const samples = min > 1 ? [Math.floor(min / 2), min * 2] : [300]
  return samples.map((students) => {
    const bill = subscriptionBill({ price, limits: { quantity, min_quantity: min } }, students)
    return line(`Sekolah dengan ${formatNumber(students)} siswa aktif`, bill.quantity)
  })
}

/**
 * Akibat pada produk setelah paket disimpan/dihapus: backend hanya menerima satu paket aktif per
 * produk, dan tanpa paket aktif sekolah tidak bisa berlangganan.
 */
export function activationNotice(plans, { id, product, isActive }) {
  const other = plans.find((p) => p.product === product && p.isActive && p.id !== id)
  if (isActive && other)
    return `Produk ini sudah punya paket aktif (${other.name}). Nonaktifkan paket itu lebih dulu.`
  const wasActive = plans.some((p) => p.id === id && p.isActive)
  if (!isActive && wasActive && !other)
    return product === 'exam'
      ? 'Tidak akan ada paket Ujian yang aktif: event baru memakai harga cadangan server, yang bawaannya Rp0.'
      : 'Tidak akan ada paket yang aktif: sekolah tidak bisa mengajukan langganan baru untuk produk ini.'
  return null
}
