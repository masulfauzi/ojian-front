// Pemetaan kontrak konsol platform: /platform/dashboard, /platform/schools, /platform/exam-calendar.
// Sumber: backend internal/modules/platform/dto.go dan forecast.go.
import { http, unwrap, unwrapList } from '@/shared/api/http'
import { remapFieldErrors } from '@/shared/api/errors'

const number = (value) => Number(value ?? 0)
const PRODUCTS = ['admin', 'learning', 'exam']
const byProduct = (data) => Object.fromEntries(PRODUCTS.map((p) => [p, number(data?.[p])]))

/** EntitlementItem. Waktu dalam WIB; `validUntil` eksklusif. */
export const toEntitlementItem = (data) => ({
  id: data.id,
  schoolId: data.school_id,
  schoolName: data.school_name,
  product: data.product,
  source: data.source,
  status: data.status,
  validFrom: data.valid_from,
  validUntil: data.valid_until ?? null,
  planName: data.plan_name ?? null,
  invoiceNumber: data.invoice_number ?? null,
  notes: data.notes ?? null,
})

/** EventItem. */
export const toEventItem = (data) => ({
  id: data.id,
  schoolId: data.school_id,
  schoolName: data.school_name,
  name: data.name,
  category: data.category,
  status: data.status,
  startsOn: data.starts_on,
  endsOn: data.ends_on,
  participants: number(data.participants),
  paidParticipants: number(data.paid_participants),
})

export const toDashboard = (data) => ({
  generatedAt: data.generated_at,
  schools: {
    total: number(data.schools?.total),
    active: number(data.schools?.active),
    inactive: number(data.schools?.inactive),
    trial: number(data.schools?.trial),
  },
  paying: byProduct(data.paying),
  revenue: {
    monthStart: data.revenue?.month_start ?? null,
    semesterStart: data.revenue?.semester_start ?? null,
    month: number(data.revenue?.month),
    semester: number(data.revenue?.semester),
    monthByProduct: byProduct(data.revenue?.month_by_product),
    semesterByProduct: byProduct(data.revenue?.semester_by_product),
  },
  unpaid: {
    count: number(data.unpaid?.count),
    total: number(data.unpaid?.total),
    overdueCount: number(data.unpaid?.overdue_count),
    overdueTotal: number(data.unpaid?.overdue_total),
  },
  exams: {
    activeNow: number(data.exams?.active_now),
    upcoming: number(data.exams?.upcoming),
    participantsNext: number(data.exams?.participants_next),
  },
  expiring: (data.expiring ?? []).map(toEntitlementItem),
})

/** SchoolSummary. */
export const toSchoolSummary = (data) => ({
  id: data.id,
  code: data.code,
  npsn: data.npsn ?? null,
  name: data.name,
  educationLevel: data.education_level,
  city: data.city ?? null,
  province: data.province ?? null,
  isActive: Boolean(data.is_active),
  createdAt: data.created_at,
  products: (data.products ?? []).map((p) => ({
    product: p.product,
    source: p.source,
    validUntil: p.valid_until ?? null,
    daysLeft: p.days_left ?? null,
  })),
  trial: {
    status: data.trial?.status ?? 'none',
    endsAt: data.trial?.ends_at ?? null,
    examTrialAvailable: Boolean(data.trial?.exam_trial_available),
  },
  students: number(data.students),
  teachers: number(data.teachers),
  lastActivityAt: data.last_activity_at ?? null,
  unpaidInvoices: number(data.unpaid_invoices),
  unpaidTotal: number(data.unpaid_total),
})

/** SchoolDetail. */
export const toSchoolDetail = (data) => ({
  ...toSchoolSummary(data),
  timezone: data.timezone || 'Asia/Jakarta',
  entitlements: (data.entitlements ?? []).map(toEntitlementItem),
  invoices: (data.invoices ?? []).map((i) => ({
    id: i.id,
    number: i.number,
    kind: i.kind,
    product: i.product,
    amount: number(i.amount),
    status: i.status,
    issuedAt: i.issued_at,
    dueAt: i.due_at,
    paidAt: i.paid_at ?? null,
  })),
  events: {
    byStatus: data.exam_events?.by_status ?? {},
    recent: (data.exam_events?.recent ?? []).map(toEventItem),
  },
  usage: {
    year: data.usage?.year,
    activeStudents: number(data.usage?.active_students),
    teachers: number(data.usage?.teachers),
    users: number(data.usage?.users),
    eventsThisYear: number(data.usage?.events_this_year),
    participantsBilled: number(data.usage?.participants_billed),
    paidThisYear: number(data.usage?.paid_this_year),
  },
})

/** ExamCalendar: event dan perkiraan beban; jam dalam WIB (`timezone`). */
export const toExamCalendar = (data) => ({
  from: data.from,
  to: data.to,
  timezone: data.timezone || 'Asia/Jakarta',
  events: (data.events ?? []).map(toEventItem),
  days: (data.days ?? []).map((d) => ({
    date: d.date,
    schedules: number(d.schedules),
    schools: number(d.schools),
    participants: number(d.participants),
    peakConcurrent: number(d.peak_concurrent),
    peakHour: d.peak_hour ?? null,
    hours: (d.hours ?? []).map((h) => ({
      hour: h.hour,
      schedules: number(h.schedules),
      participants: number(h.participants),
    })),
  })),
  peak: data.peak ?? null,
})

export const getDashboard = async () => toDashboard(unwrap(await http.get('/platform/dashboard')))

export async function listPlatformSchools({
  page = 1,
  limit = 10,
  search,
  isActive,
  product,
  trial,
  hasUnpaid,
  sort,
} = {}) {
  const params = { page, limit }
  if (search) params.search = search
  if (typeof isActive === 'boolean') params.is_active = isActive
  if (product) params.product = product
  if (trial) params.trial = trial
  if (typeof hasUnpaid === 'boolean') params.has_unpaid = hasUnpaid
  if (sort) params.sort = sort
  const { items, meta } = unwrapList(await http.get('/platform/schools', { params }))
  return { items: items.map(toSchoolSummary), meta }
}

export const getPlatformSchool = async (id) =>
  toSchoolDetail(unwrap(await http.get(`/platform/schools/${id}`)))

/** Aktifkan/nonaktifkan sekolah; alasan dicatat di audit log. */
export async function setSchoolActive(id, { isActive, reason }) {
  const res = await http
    .patch(`/platform/schools/${id}`, { is_active: isActive, reason })
    .catch((error) => {
      throw remapFieldErrors(error, { is_active: 'isActive' })
    })
  return toSchoolDetail(unwrap(res))
}

/** `from`/`to`: 'YYYY-MM-DD', inklusif, maksimal 92 hari. */
export const getExamCalendar = async ({ from, to }) =>
  toExamCalendar(unwrap(await http.get('/platform/exam-calendar', { params: { from, to } })))
