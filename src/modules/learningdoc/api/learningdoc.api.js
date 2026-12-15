// Kontrak modul backend `learningdoc` (Swagger: Perangkat Pembelajaran).
import { http, unwrap } from '@/shared/api/http'
import { remapFieldErrors } from '@/shared/api/errors'
import { download, exportName, scoped, toSubjectRef, toTeacherRef } from '@/modules/administration'

const rethrow = (error) => {
  throw remapFieldErrors(error, { is_required: 'isRequired', sort_order: 'sortOrder' })
}

const toTypeRef = (data) => ({
  id: data.id,
  code: data.code,
  name: data.name,
  // subject | class
  scope: data.scope,
})

// ---- Jenis perangkat ----

export const toDocType = (data) => ({
  ...toTypeRef(data),
  description: data.description ?? '',
  isRequired: Boolean(data.is_required),
  sortOrder: data.sort_order ?? 0,
  isActive: Boolean(data.is_active),
})

export async function listDocTypes({ schoolId } = {}) {
  const res = await http.get('/learning-doc-types', { params: scoped({ schoolId }) })
  return (unwrap(res) ?? []).map(toDocType)
}

function docTypeBody(values, schoolId) {
  const body = {
    code: values.code,
    name: values.name,
    description: values.description ?? '',
    scope: values.scope,
    is_required: values.isRequired,
    sort_order: values.sortOrder,
    is_active: values.isActive,
  }
  if (schoolId) body.school_id = schoolId
  return body
}

export const createDocType = (values, { schoolId } = {}) =>
  http.post('/learning-doc-types', docTypeBody(values, schoolId)).catch(rethrow)

/** PUT mengganti semua isian. */
export const updateDocType = (id, values, { schoolId } = {}) =>
  http.put(`/learning-doc-types/${id}`, docTypeBody(values, schoolId)).catch(rethrow)

export const deleteDocType = (id, { schoolId } = {}) =>
  http.delete(`/learning-doc-types/${id}`, { params: scoped({ schoolId }) })

/** Kode yang sudah ada dilewati. */
export async function loadPreset(preset, { schoolId } = {}) {
  const body = { preset }
  if (schoolId) body.school_id = schoolId
  const data = unwrap(await http.post('/learning-doc-types/presets', body)) ?? {}
  return { created: data.created ?? [], skipped: data.skipped ?? [] }
}

// ---- Pengaturan semester ----

const toRequirement = (data) => ({
  docType: toTypeRef(data.doc_type),
  isRequired: Boolean(data.is_required),
  isActive: Boolean(data.is_active),
  dueDate: data.due_date ?? null,
})

export async function listRequirements(scope = {}) {
  const res = await http.get('/learning-doc-requirements', { params: scoped(scope) })
  return (unwrap(res)?.items ?? []).map(toRequirement)
}

/** `items`: [{ docTypeId, dueDate, isActive }]; jenis yang tidak disebut tidak berubah. */
export async function saveRequirements(items, { schoolId, semesterId } = {}) {
  const body = {
    items: items.map((item) => ({
      doc_type_id: item.docTypeId,
      due_date: item.dueDate,
      is_active: item.isActive,
    })),
  }
  if (schoolId) body.school_id = schoolId
  const res = await http.put('/learning-doc-requirements', body, {
    params: scoped({ semesterId }),
  })
  return (unwrap(res)?.items ?? []).map(toRequirement)
}

// ---- Kewajiban guru ----

export const toCounts = (data = {}) => ({
  required: data.required ?? 0,
  pending: data.pending ?? 0,
  submitted: data.submitted ?? 0,
  revision: data.revision ?? 0,
  approved: data.approved ?? 0,
  overdue: data.overdue ?? 0,
  completionPercent: data.completion_percent ?? 0,
  progressPercent: data.progress_percent ?? 0,
})

export const toObligation = (data) => ({
  key: [data.doc_type.id, data.subject.id, data.class?.id ?? data.grade_level].join(':'),
  docType: toTypeRef(data.doc_type),
  required: Boolean(data.required),
  dueDate: data.due_date ?? null,
  overdue: Boolean(data.overdue),
  subject: toSubjectRef(data.subject),
  gradeLevel: data.grade_level,
  // Hanya untuk satuan per kelas.
  class: data.class ? { id: data.class.id, name: data.class.name } : null,
  classes: data.classes ?? [],
  status: data.status,
  // null sampai unggahan pertama.
  submissionId: data.submission_id ?? null,
  version: data.version ?? 0,
  fileCount: data.file_count ?? 0,
  submittedAt: data.submitted_at ?? null,
  reviewNote: data.review_note ?? '',
})

export async function getMyObligations({ semesterId } = {}) {
  const res = await http.get('/learning-docs/me', { params: scoped({ semesterId }) })
  const data = unwrap(res) ?? {}
  return { summary: toCounts(data.summary), items: (data.items ?? []).map(toObligation) }
}

// ---- Pengumpulan ----

export const toSubmission = (data) => ({
  id: data.id,
  docType: toTypeRef(data.doc_type),
  teacher: toTeacherRef(data.teacher),
  subject: toSubjectRef(data.subject),
  gradeLevel: data.grade_level,
  class: data.class ? { id: data.class.id, name: data.class.name } : null,
  status: data.status,
  version: data.version ?? 0,
  fileCount: data.file_count ?? 0,
  submittedAt: data.submitted_at ?? null,
  reviewer: data.reviewer?.name ?? '',
  reviewedAt: data.reviewed_at ?? null,
  reviewNote: data.review_note ?? '',
})

// URL bertanda tangan di respons tidak dipakai: umurnya pendek, jadi diminta saat berkas dibuka.
export const toDetail = (data) => ({
  ...toSubmission(data),
  files: (data.files ?? []).map((file) => ({
    id: file.media_id,
    name: file.original_name,
    mimeType: file.mime_type,
    size: file.size_bytes,
    uploadedAt: file.uploaded_at,
  })),
  history: (data.history ?? []).map((item) => ({
    action: item.action,
    version: item.version,
    actor: item.actor?.name ?? '',
    // Nama berkas untuk unggah/hapus; catatan untuk aksi lain.
    note: item.note ?? '',
    createdAt: item.created_at,
  })),
})

const detailOf = (res) => toDetail(unwrap(res))

export const getMySubmission = async (id) =>
  detailOf(await http.get(`/learning-docs/me/submissions/${id}`))

/** Satu berkas per permintaan. */
export async function uploadFile(obligation, file, { semesterId } = {}) {
  const form = new FormData()
  form.append('doc_type_id', obligation.docType.id)
  form.append('subject_id', obligation.subject.id)
  if (obligation.class) form.append('class_id', obligation.class.id)
  else form.append('grade_level', String(obligation.gradeLevel))
  form.append('file', file)
  const config = { params: scoped({ semesterId }), timeout: 180_000 }
  return detailOf(await http.post('/learning-docs/me/files', form, config))
}

export const removeFile = async (id, fileId) =>
  detailOf(await http.delete(`/learning-docs/me/submissions/${id}/files/${fileId}`))

export const submitDoc = async (id, note = '') =>
  detailOf(await http.post(`/learning-docs/me/submissions/${id}/submit`, { note }))

// ---- Verifikasi ----

/** Antrean satu semester, yang paling lama menunggu lebih dulu. */
export async function listSubmissions({ statuses = [], ...scope } = {}) {
  const params = scoped(scope, statuses.length ? { status: statuses.join(',') } : {})
  const res = await http.get('/learning-docs/submissions', { params })
  return (unwrap(res)?.items ?? []).map(toSubmission)
}

export const getSubmission = async (id, { schoolId } = {}) =>
  detailOf(await http.get(`/learning-docs/submissions/${id}`, { params: scoped({ schoolId }) }))

/** `action`: approve | revision | reopen. Catatan wajib untuk revision dan reopen. */
export const reviewDoc = async (id, action, note = '') =>
  detailOf(await http.post(`/learning-docs/submissions/${id}/${action}`, { note }))

/** URL bertanda tangan berumur pendek; selalu dikirim sebagai unduhan (attachment). */
export async function getFileUrl(id, fileId, { schoolId } = {}) {
  const path = `/learning-docs/submissions/${id}/files/${fileId}/url`
  return unwrap(await http.get(path, { params: scoped({ schoolId }) })).url
}

// ---- Rekap ----

const toGroup = (ref, extra, data) => ({ id: ref.id, name: ref.name, extra, ...toCounts(data) })

export async function getCompleteness(scope = {}) {
  const res = await http.get('/learning-docs/completeness', { params: scoped(scope) })
  const data = unwrap(res) ?? {}
  return {
    today: data.today ?? null,
    school: toCounts(data.school),
    teacher: (data.by_teacher ?? []).map((g) => toGroup(g.teacher, g.teacher.username ?? '', g)),
    subject: (data.by_subject ?? []).map((g) => toGroup(g.subject, g.subject.code ?? '', g)),
    type: (data.by_doc_type ?? []).map((g) => ({
      ...toGroup(g.doc_type, g.doc_type.code, g),
      dueDate: g.due_date ?? null,
    })),
  }
}

export const exportCompleteness = ({ semesterLabel, ...scope } = {}) =>
  download(
    '/learning-docs/completeness/export',
    scoped(scope),
    exportName('rekap-perangkat', semesterLabel, 'xlsx'),
  )
