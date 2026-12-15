// Pemetaan kontrak endpoint /billing. Sumber: Swagger exam-api — ProductStatusResponse,
// EntitlementResponse, PlanResponse, InvoiceResponse, SubscriptionResponse, PaymentInstructionsResponse.
import { http, unwrap, unwrapList } from '@/shared/api/http'
import { readBlobError } from '@/shared/api/errors'
import { filenameFromDisposition } from '@/shared/utils/download'

/** EntitlementResponse (ringkas, untuk status produk). */
export const toEntitlement = (data) =>
  data
    ? {
        id: data.id,
        schoolId: data.school_id ?? null,
        schoolName: data.school_name ?? null,
        product: data.product,
        planName: data.plan_name ?? null,
        semesterId: data.semester_id ?? null,
        semesterLabel: data.semester_label ?? null,
        validFrom: data.valid_from ?? null,
        validUntil: data.valid_until ?? null,
        // pending | active | expired | cancelled
        status: data.status,
        // payment | manual | trial
        source: data.source,
        invoiceId: data.invoice_id ?? null,
        notes: data.notes ?? null,
      }
    : null

/** PlanResponse (ringkas). */
export const toPlan = (data) =>
  data
    ? {
        id: data.id,
        product: data.product,
        code: data.code,
        name: data.name,
        description: data.description ?? null,
        billingMode: data.billing_mode,
        price: Number(data.price ?? 0),
        limits: data.limits ?? {},
        isActive: data.is_active ?? true,
      }
    : null

/**
 * ProductStatusResponse:
 *   { product, active, state, valid_until, grace_until, current?, pending?,
 *     exam_trial_available?, exam_trial_max_participants?, plan? }
 * `state`: active | trial | grace | expired | none | per_event (exam) | free (core).
 */
export const toProductStatus = (data) => ({
  product: data.product,
  active: Boolean(data.active),
  state: data.state ?? null,
  validUntil: data.valid_until ?? null,
  graceUntil: data.grace_until ?? null,
  current: toEntitlement(data.current),
  pending: toEntitlement(data.pending),
  examTrialAvailable: Boolean(data.exam_trial_available),
  examTrialMaxParticipants: data.exam_trial_max_participants ?? 0,
  plan: toPlan(data.plan),
})

/** Status semua produk sekolah pengguna (pengguna platform wajib mengirim `schoolId`). */
export async function fetchProducts({ schoolId } = {}) {
  const res = await http.get('/billing/products', {
    params: schoolId ? { school_id: schoolId } : undefined,
  })
  return (unwrap(res) ?? []).map(toProductStatus)
}

/** Entitlement yang sedang aktif (trial, berbayar, manual) untuk semua produk sekolah. */
export async function listActiveEntitlements({ schoolId } = {}) {
  const params = { status: 'active', limit: 100 }
  if (schoolId) params.school_id = schoolId
  return unwrapList(await http.get('/billing/entitlements', { params })).items.map(toEntitlement)
}

/** Jatah trial event ujian sekolah yang belum dipakai: `{ maxParticipants }` atau null. */
export async function fetchExamTrial({ schoolId } = {}) {
  const exam = (await fetchProducts({ schoolId })).find((s) => s.product === 'exam')
  return exam?.examTrialAvailable ? { maxParticipants: exam.examTrialMaxParticipants } : null
}

/** Item invoice: { description, quantity, unit_price, amount, student_id? }. */
const toInvoiceItem = (data) => ({
  description: data.description,
  quantity: data.quantity ?? 0,
  unitPrice: Number(data.unit_price ?? 0),
  amount: Number(data.amount ?? 0),
})

/** InvoiceResponse. `refId`: event ujian (exam_event, exam_event_addon) atau entitlement. */
export const toInvoice = (data) => ({
  id: data.id,
  schoolId: data.school_id ?? null,
  schoolName: data.school_name ?? null,
  number: data.number,
  // subscription | exam_event | exam_event_addon
  kind: data.kind,
  refId: data.ref_id,
  quantity: data.quantity ?? 0,
  unitPrice: Number(data.unit_price ?? 0),
  amount: Number(data.amount ?? 0),
  // unpaid | paid | void
  status: data.status,
  issuedAt: data.issued_at,
  dueAt: data.due_at ?? null,
  paidAt: data.paid_at ?? null,
  provider: data.provider ?? null,
  providerRef: data.provider_ref ?? null,
  voidedAt: data.voided_at ?? null,
  voidReason: data.void_reason ?? null,
  notes: data.notes ?? null,
  items: (data.items ?? []).map(toInvoiceItem),
})

/** Invoice sekolah, terbaru dulu. `examEventId`: invoice awal dan peserta tambahan event itu. */
export async function listInvoices({
  schoolId,
  page = 1,
  limit = 10,
  status,
  kind,
  examEventId,
} = {}) {
  const params = { page, limit }
  if (schoolId) params.school_id = schoolId
  if (status) params.status = status
  if (kind) params.kind = kind
  if (examEventId) params.exam_event_id = examEventId
  const { items, meta } = unwrapList(await http.get('/billing/invoices', { params }))
  return { items: items.map(toInvoice), meta }
}

/** Semua invoice milik satu event ujian (awal dan peserta tambahan), terbaru dulu. */
export async function listEventInvoices(eventId, { schoolId } = {}) {
  const all = []
  for (let page = 1; ; page += 1) {
    const { items, meta } = await listInvoices({
      schoolId,
      examEventId: eventId,
      page,
      limit: 100,
    })
    all.push(...items)
    if (!items.length || page >= meta.totalPages) return all
  }
}

export async function getInvoice(id) {
  return toInvoice(unwrap(await http.get(`/billing/invoices/${id}`)))
}

/**
 * PDF invoice sebagai `{ blob, filename }`. Backend tidak membuka header Content-Disposition
 * lewat CORS, jadi nama cadangan memakai nomor invoice dengan pola yang sama.
 */
export async function downloadInvoicePdf({ id, number }) {
  try {
    const res = await http.get(`/billing/invoices/${id}/pdf`, {
      responseType: 'blob',
      timeout: 60_000,
    })
    return {
      blob: res.data,
      filename: filenameFromDisposition(
        res.headers?.['content-disposition'],
        `${number.replaceAll('/', '-')}.pdf`,
      ),
    }
  } catch (error) {
    throw await readBlobError(error)
  }
}

/**
 * Ajukan langganan semester produk admin/learning (hanya pengguna sekolah). Langganan menunggu
 * pembayaran; produk aktif setelah invoice ditandai lunas.
 */
export async function requestSubscription({ product, semesterId }) {
  const data = unwrap(
    await http.post('/billing/subscriptions', { product, semester_id: semesterId }),
  )
  return { entitlement: toEntitlement(data.entitlement), invoice: toInvoice(data.invoice) }
}

/** PaymentInstructionsResponse: rekening transfer manual dan kontak konfirmasi. */
export const toPaymentInstructions = (data) => ({
  bankName: data.bank_name,
  accountNumber: data.account_number,
  accountHolder: data.account_holder,
  confirmationContact: data.confirmation_contact,
  confirmationEmail: data.confirmation_email ?? null,
  notes: data.notes ?? null,
  updatedAt: data.updated_at ?? null,
})

export const getPaymentInstructions = async () =>
  toPaymentInstructions(unwrap(await http.get('/billing/payment-instructions')))
