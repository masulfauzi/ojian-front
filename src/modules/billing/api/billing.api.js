// Pemetaan kontrak endpoint /billing. Sumber: Swagger exam-api — ProductStatusResponse,
// EntitlementResponse, PlanResponse, InvoiceResponse.
import { http, unwrap, unwrapList } from '@/shared/api/http'

/** EntitlementResponse (ringkas, untuk status produk). */
export const toEntitlement = (data) =>
  data
    ? {
        id: data.id,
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

/** Jatah trial event ujian sekolah yang belum dipakai: `{ maxParticipants }` atau null. */
export async function fetchExamTrial({ schoolId } = {}) {
  const exam = (await fetchProducts({ schoolId })).find((s) => s.product === 'exam')
  return exam?.examTrialAvailable ? { maxParticipants: exam.examTrialMaxParticipants } : null
}

/** InvoiceResponse (ringkas). `refId`: event ujian atau entitlement. */
export const toInvoice = (data) => ({
  id: data.id,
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
  voidReason: data.void_reason ?? null,
})

const EVENT_INVOICE_KINDS = ['exam_event', 'exam_event_addon']
const INVOICE_PAGE = 100

/**
 * Invoice milik satu event ujian (awal dan peserta tambahan), terbaru dulu. Backend tidak punya
 * filter `ref_id`, jadi semua invoice event sekolah dibaca lalu disaring di sini.
 */
export async function listEventInvoices(eventId, { schoolId } = {}) {
  const perKind = await Promise.all(
    EVENT_INVOICE_KINDS.map(async (kind) => {
      const all = []
      for (let page = 1; ; page += 1) {
        const params = { page, limit: INVOICE_PAGE, kind }
        if (schoolId) params.school_id = schoolId
        const { items, meta } = unwrapList(await http.get('/billing/invoices', { params }))
        all.push(...items)
        if (!items.length || page >= meta.totalPages) return all
      }
    }),
  )
  return perKind
    .flat()
    .filter((item) => item.ref_id === eventId)
    .map(toInvoice)
    .sort((a, b) => Date.parse(b.issuedAt) - Date.parse(a.issuedAt))
}
