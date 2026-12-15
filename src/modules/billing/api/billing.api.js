// Pemetaan kontrak endpoint /billing. Sumber: Swagger exam-api — ProductStatusResponse,
// EntitlementResponse, PlanResponse.
import { http, unwrap } from '@/shared/api/http'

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
