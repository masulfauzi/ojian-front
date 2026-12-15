// Pemetaan kontrak penagihan platform: /platform/plans, /platform/invoices,
// /platform/entitlements, /platform/payment-instructions.
// Sumber: backend internal/modules/billing/dto.go. Bentuk respons sama dengan modul billing.
import { http, unwrap, unwrapList } from '@/shared/api/http'
import { remapFieldErrors } from '@/shared/api/errors'
import { toEntitlement, toInvoice, toPaymentInstructions, toPlan } from '@/modules/billing'

const FIELD_MAP = {
  'limits.quantity': 'quantity',
  'limits.min_quantity': 'minQuantity',
  is_active: 'isActive',
  provider_ref: 'providerRef',
  paid_at: 'paidAt',
  school_id: 'schoolId',
  semester_id: 'semesterId',
  valid_from: 'validFrom',
  valid_until: 'validUntil',
  bank_name: 'bankName',
  account_number: 'accountNumber',
  account_holder: 'accountHolder',
  confirmation_contact: 'confirmationContact',
  confirmation_email: 'confirmationEmail',
}
const rethrow = (error) => {
  throw remapFieldErrors(error, FIELD_MAP)
}

// ---- Paket ----

/** PlanRequest. Minimum hanya berlaku untuk aturan siswa aktif. */
export const toPlanBody = (values) => ({
  product: values.product,
  code: values.code,
  name: values.name,
  description: values.description ?? null,
  price: values.price,
  limits: {
    quantity: values.quantity,
    ...(values.quantity === 'active_students' && values.minQuantity
      ? { min_quantity: values.minQuantity }
      : {}),
  },
  is_active: values.isActive,
})

export const listPlans = async () => (unwrap(await http.get('/platform/plans')) ?? []).map(toPlan)

export const createPlan = async (values) =>
  toPlan(unwrap(await http.post('/platform/plans', toPlanBody(values)).catch(rethrow)))

export const updatePlan = async (id, values) =>
  toPlan(unwrap(await http.put(`/platform/plans/${id}`, toPlanBody(values)).catch(rethrow)))

export const deletePlan = (id) => http.delete(`/platform/plans/${id}`)

// ---- Invoice ----

export async function listPlatformInvoices({
  page = 1,
  limit = 10,
  schoolId,
  status,
  kind,
  search,
  from,
  to,
} = {}) {
  const params = { page, limit }
  if (schoolId) params.school_id = schoolId
  if (status) params.status = status
  if (kind) params.kind = kind
  if (search) params.search = search
  if (from) params.from = from
  if (to) params.to = to
  const { items, meta } = unwrapList(await http.get('/platform/invoices', { params }))
  return { items: items.map(toInvoice), meta }
}

/** MarkPaidRequest. Penyedia tidak dikirim: backend selalu mencatat `manual`. */
export function toMarkPaidBody({ paidAt, providerRef, notes }) {
  const body = { paid_at: paidAt }
  if (providerRef) body.provider_ref = providerRef
  if (notes) body.notes = notes
  return body
}

export const markInvoicePaid = async (id, values) =>
  toInvoice(
    unwrap(
      await http.post(`/platform/invoices/${id}/mark-paid`, toMarkPaidBody(values)).catch(rethrow),
    ),
  )

export const voidInvoice = async (id, reason) =>
  toInvoice(unwrap(await http.post(`/platform/invoices/${id}/void`, { reason }).catch(rethrow)))

// ---- Langganan ----

export async function listPlatformEntitlements({
  page = 1,
  limit = 10,
  schoolId,
  product,
  status,
} = {}) {
  const params = { page, limit }
  if (schoolId) params.school_id = schoolId
  if (product) params.product = product
  if (status) params.status = status
  const { items, meta } = unwrapList(await http.get('/platform/entitlements', { params }))
  return { items: items.map(toEntitlement), meta }
}

/** GrantRequest: semester ATAU rentang tanggal (zona waktu sekolah, inklusif). */
export function toGrantBody(values) {
  const body = { school_id: values.schoolId, product: values.product }
  if (values.mode === 'semester') body.semester_id = values.semesterId
  else Object.assign(body, { valid_from: values.validFrom, valid_until: values.validUntil })
  if (values.notes) body.notes = values.notes
  return body
}

export const grantEntitlement = async (values) =>
  toEntitlement(
    unwrap(await http.post('/platform/entitlements', toGrantBody(values)).catch(rethrow)),
  )

export const cancelEntitlement = async (id, reason) =>
  toEntitlement(
    unwrap(await http.post(`/platform/entitlements/${id}/cancel`, { reason }).catch(rethrow)),
  )

// ---- Instruksi pembayaran ----

export const getPaymentSettings = async () =>
  toPaymentInstructions(unwrap(await http.get('/platform/payment-instructions')))

export const updatePaymentSettings = async (values) =>
  toPaymentInstructions(
    unwrap(
      await http
        .put('/platform/payment-instructions', {
          bank_name: values.bankName,
          account_number: values.accountNumber,
          account_holder: values.accountHolder,
          confirmation_contact: values.confirmationContact,
          confirmation_email: values.confirmationEmail,
          notes: values.notes,
        })
        .catch(rethrow),
    ),
  )
