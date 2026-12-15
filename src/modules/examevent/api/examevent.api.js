// Semua pemetaan kontrak endpoint /exam-events ada di file ini.
// Sumber: ojian-back internal/modules/examevent/dto.go (EventRequest/Response, SummaryResponse,
// StudentResponse, AddonResponse). Tanggal event 'YYYY-MM-DD' menurut zona waktu sekolah.
import { http, unwrap, unwrapList } from '@/shared/api/http'
import { remapFieldErrors } from '@/shared/api/errors'
import { DEFAULT_TIMEZONE } from '@/shared/constants/timezones'

const FIELD_MAP = {
  semester_id: 'semesterId',
  starts_on: 'startsOn',
  ends_on: 'endsOn',
  class_ids: 'classIds',
  student_ids: 'studentIds',
}

const rethrow = (error) => {
  throw remapFieldErrors(error, FIELD_MAP)
}

const scoped = (schoolId, params = {}) => (schoolId ? { ...params, school_id: schoolId } : params)

const toSummary = (data) =>
  data
    ? {
        targetClasses: data.target_classes ?? 0,
        activeStudents: data.active_students ?? 0,
        registered: data.registered_participants ?? 0,
        paid: data.paid_participants ?? 0,
        unregistered: data.unregistered_students ?? 0,
        schedules: data.schedules ?? 0,
        pricePerParticipant: Number(data.price_per_participant ?? 0),
        estimatedAmount: Number(data.estimated_amount ?? 0),
      }
    : null

/** EventResponse. `classes` dan `summary` hanya ada pada detail. */
export const toEvent = (data) => ({
  id: data.id,
  schoolId: data.school_id,
  academicYearId: data.academic_year_id,
  academicYearName: data.academic_year_name ?? '',
  semesterId: data.semester_id,
  semesterTerm: data.semester_term,
  name: data.name,
  category: data.category,
  startsOn: data.starts_on,
  endsOn: data.ends_on,
  days: data.days ?? null,
  timezone: data.timezone || DEFAULT_TIMEZONE,
  status: data.status,
  isLegacy: Boolean(data.is_legacy),
  // null sebelum diajukan; 0 = jatah trial.
  pricePerParticipant: data.price_per_participant ?? null,
  paidParticipants: data.paid_participants ?? 0,
  submittedAt: data.submitted_at ?? null,
  activatedAt: data.activated_at ?? null,
  closedAt: data.closed_at ?? null,
  cancelledAt: data.cancelled_at ?? null,
  cancelReason: data.cancel_reason ?? null,
  creatorName: data.creator_name ?? null,
  classes: (data.classes ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    gradeLevel: c.grade_level ?? null,
  })),
  summary: toSummary(data.summary),
})

export const toEventStudent = (data) => ({
  studentId: data.student_id,
  name: data.name,
  nis: data.nis ?? null,
  nisn: data.nisn ?? null,
  classId: data.class_id ?? null,
  className: data.class_name ?? null,
  source: data.source,
  invoiceId: data.invoice_id ?? null,
  createdAt: data.created_at,
})

export const toAddon = (data) => ({
  invoiceId: data.invoice_id,
  invoiceNumber: data.invoice_number,
  participants: data.participants,
  pricePerParticipant: Number(data.price_per_participant ?? 0),
  amount: Number(data.amount ?? 0),
})

/** Body EventRequest (PUT mengganti seluruh data, jadi semua field selalu dikirim). */
export const toEventBody = (values) => ({
  name: values.name,
  category: values.category,
  semester_id: values.semesterId,
  starts_on: values.startsOn,
  ends_on: values.endsOn,
  class_ids: values.classIds ?? [],
})

export async function listEvents({
  schoolId,
  page = 1,
  limit = 10,
  semesterId,
  status,
  category,
  search,
} = {}) {
  const params = scoped(schoolId, { page, limit })
  if (semesterId) params.semester_id = semesterId
  if (status) params.status = status
  if (category) params.category = category
  if (search) params.search = search
  const { items, meta } = unwrapList(await http.get('/exam-events', { params }))
  return { items: items.map(toEvent), meta }
}

/** Event untuk pilihan (filter dan form jadwal), maks 100 terbaru. */
export async function listEventOptions({ schoolId, status, semesterId } = {}) {
  const { items } = await listEvents({ schoolId, status, semesterId, limit: 100 })
  return items
}

export async function getEvent(id, { schoolId } = {}) {
  const res = await http.get(`/exam-events/${id}`, { params: scoped(schoolId) })
  return toEvent(unwrap(res))
}

/** Hanya pengguna sekolah (backend menolak pengguna platform). */
export async function createEvent(values) {
  const res = await http.post('/exam-events', toEventBody(values)).catch(rethrow)
  return toEvent(unwrap(res))
}

export async function updateEvent(id, values, { schoolId } = {}) {
  const res = await http
    .put(`/exam-events/${id}`, toEventBody(values), { params: scoped(schoolId) })
    .catch(rethrow)
  return toEvent(unwrap(res))
}

export async function deleteEvent(id, { schoolId } = {}) {
  await http.delete(`/exam-events/${id}`, { params: scoped(schoolId) })
}

const action =
  (path) =>
  async (id, { schoolId } = {}) => {
    const res = await http
      .post(`/exam-events/${id}/${path}`, null, { params: scoped(schoolId) })
      .catch(rethrow)
    return toEvent(unwrap(res))
  }

/** Draft → awaiting_payment, atau langsung active bila memakai jatah trial. */
export const submitEvent = action('submit')
/** Hanya draft atau awaiting_payment; tagihan yang belum lunas ikut dibatalkan. */
export const cancelEvent = action('cancel')

export async function listEventStudents(id, { schoolId } = {}) {
  const res = await http.get(`/exam-events/${id}/students`, { params: scoped(schoolId) })
  return (unwrap(res) ?? []).map(toEventStudent)
}

/** Terbitkan invoice peserta tambahan; siswa menjadi peserta setelah invoice lunas. */
export async function requestParticipants(id, studentIds, { schoolId } = {}) {
  const res = await http
    .post(
      `/exam-events/${id}/participants`,
      { student_ids: studentIds },
      { params: scoped(schoolId) },
    )
    .catch(rethrow)
  return toAddon(unwrap(res))
}
