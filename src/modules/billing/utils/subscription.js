const OFFSET = /([+-])(\d{2}):(\d{2})$/

/**
 * Tanggal 'YYYY-MM-DD' menurut offset di teks waktunya sendiri. Backend mengirim waktu dalam zona
 * sekolah (mis. +09:00), jadi tanggalnya tidak bergeser bila perangkat memakai zona lain.
 */
export function ownDate(iso, shiftMs = 0) {
  const ms = Date.parse(iso ?? '')
  if (Number.isNaN(ms)) return null
  const [, sign, hours, minutes] = OFFSET.exec(iso) ?? [null, '+', '0', '0']
  const offset = (Number(hours) * 60 + Number(minutes)) * (sign === '-' ? -1 : 1)
  return new Date(ms + shiftMs + offset * 60_000).toISOString().slice(0, 10)
}

/** Hari terakhir berlaku: batas akhir backend eksklusif (00.00 hari setelah semester berakhir). */
export const lastValidDate = (until) => ownDate(until, -1)

/**
 * Batas akhir masa berlaku produk (eksklusif) dalam zona sekolah. `current.validUntil` selalu
 * memakai zona waktu sekolah, `validUntil` tidak selalu.
 */
export const productUntil = (status) => status.current?.validUntil ?? status.validUntil

/** Kuantitas langganan bertarif tetap/per siswa aktif (sejalan dengan Limits.QuantityFor backend). */
export const isPerStudent = (plan) => plan?.limits?.quantity === 'active_students'

/**
 * Rincian tagihan langganan semester: kuantitas × harga. `students` null = jumlah siswa tidak
 * diketahui; total tidak dapat dihitung. Tagihan akhir selalu mengikuti invoice dari backend.
 */
export function subscriptionBill(plan, students = null) {
  const perStudent = isPerStudent(plan)
  const minimum = plan?.limits?.min_quantity ?? 0
  if (perStudent && students === null) {
    return { perStudent, students, minimum, quantity: null, price: plan.price, total: null }
  }
  const quantity = Math.max(perStudent ? students : 1, minimum)
  return {
    perStudent,
    students,
    minimum,
    // Siswa di bawah kuantitas minimum paket: ditagih sejumlah minimum.
    minimumApplied: perStudent && students < minimum,
    quantity,
    price: plan.price,
    total: Math.round(quantity * plan.price * 100) / 100,
  }
}

/**
 * Langganan aktif produk untuk satu semester, atau null. Backend selalu mendahulukan langganan
 * berbayar/manual yang aktif daripada trial pada status produk; pencocokan di sini memastikan
 * langganan itu memang untuk semester yang dimaksud (trial tidak terikat semester).
 */
export const semesterEntitlement = (entitlements, product, semester) =>
  (semester && entitlements.find((e) => e.product === product && e.semesterId === semester.id)) ||
  null

/** Invoice belum dibayar dan sudah lewat jatuh tempo. */
export const isOverdue = (invoice, now = Date.now()) =>
  invoice.status === 'unpaid' && Boolean(invoice.dueAt) && Date.parse(invoice.dueAt) < now
