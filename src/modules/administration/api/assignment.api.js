// Endpoint /teaching-assignments (pembagian tugas mengajar per semester).
import { http, unwrap } from '@/shared/api/http'
import {
  download,
  exportName,
  rethrow,
  scoped,
  toClassRef,
  toSemesterRef,
  toSubjectRef,
  toTeacherRef,
} from './shared'

const PATH = '/teaching-assignments'

export const toAssignment = (data) => ({
  id: data.id,
  teacher: toTeacherRef(data.teacher),
  class: toClassRef(data.class),
  subject: toSubjectRef(data.subject),
  hoursPerWeek: data.hours_per_week,
  // main | team
  role: data.role,
  notes: data.notes ?? '',
})

export async function listAssignments({
  teacherId,
  classId,
  subjectId,
  gradeLevel,
  ...scope
} = {}) {
  const params = scoped(scope)
  if (teacherId) params.teacher_id = teacherId
  if (classId) params.class_id = classId
  if (subjectId) params.subject_id = subjectId
  if (gradeLevel) params.grade_level = gradeLevel
  const res = await http.get(PATH, { params })
  return (unwrap(res)?.items ?? []).map(toAssignment)
}

export async function createAssignment(values, scope = {}) {
  const body = {
    teacher_id: values.teacherId,
    class_id: values.classId,
    subject_id: values.subjectId,
    hours_per_week: values.hoursPerWeek,
    notes: values.notes ?? '',
  }
  if (values.role) body.role = values.role
  const res = await http.post(PATH, body, { params: scoped(scope) }).catch(rethrow)
  return toAssignment(unwrap(res))
}

/** Kelas dan mapel tidak dapat diubah (hapus lalu buat). */
export async function updateAssignment(id, values, { schoolId } = {}) {
  const body = {
    teacher_id: values.teacherId,
    hours_per_week: values.hoursPerWeek,
    role: values.role,
    notes: values.notes ?? '',
  }
  const res = await http.put(`${PATH}/${id}`, body, { params: scoped({ schoolId }) }).catch(rethrow)
  return toAssignment(unwrap(res))
}

export async function deleteAssignment(id, { schoolId } = {}) {
  await http.delete(`${PATH}/${id}`, { params: scoped({ schoolId }) })
}

// ---- Matriks & validasi ----

/** `allocated` null = mapel tidak ada di struktur kurikulum tingkat kelas itu. */
export async function getMatrix(scope = {}) {
  const data = unwrap(await http.get(`${PATH}/matrix`, { params: scoped(scope) })) ?? {}
  return {
    semester: toSemesterRef(data.semester),
    classes: (data.classes ?? []).map(toClassRef),
    subjects: (data.subjects ?? []).map(toSubjectRef),
    cells: (data.cells ?? []).map((cell) => ({
      classId: cell.class_id,
      subjectId: cell.subject_id,
      allocated: cell.allocated ?? null,
      assigned: cell.assigned ?? 0,
      status: cell.status,
      teachers: (cell.teachers ?? []).map((t) => ({
        id: t.id,
        name: t.name,
        hours: t.hours,
        role: t.role,
      })),
    })),
  }
}

/** Mapel-kelas bermasalah; `all` menyertakan yang sudah lengkap. */
export async function getValidation({ all = false, ...scope } = {}) {
  const params = scoped(scope, all ? { all: true } : {})
  const data = unwrap(await http.get(`${PATH}/validation`, { params })) ?? {}
  const summary = data.summary ?? {}
  return {
    summary: {
      pairs: summary.pairs ?? 0,
      complete: summary.complete ?? 0,
      unassigned: summary.unassigned ?? 0,
      under: summary.under ?? 0,
      over: summary.over ?? 0,
      no_allocation: summary.no_allocation ?? 0,
    },
    items: (data.items ?? []).map((item) => ({
      class: toClassRef(item.class),
      subject: toSubjectRef(item.subject),
      allocated: item.allocated ?? null,
      assigned: item.assigned ?? 0,
      teachers: item.teachers ?? 0,
      status: item.status,
      difference: item.difference ?? 0,
    })),
  }
}

// ---- Realisasi ----

const toProgress = (item) => ({
  plannedHours: item.planned_hours ?? 0,
  realizedHours: item.realized_hours ?? 0,
  meetings: item.meetings ?? 0,
  percent: item.percent ?? 0,
  scheduledHours: item.scheduled_hours_per_week ?? 0,
  // match | unscheduled | under | over
  scheduleStatus: item.schedule_status,
})

const toRealization = (data) => ({
  until: data.until ?? null,
  effectiveWeeks: data.effective_weeks ?? 0,
  plannedHours: data.summary?.planned_hours ?? 0,
  realizedHours: data.summary?.realized_hours ?? 0,
  percent: data.summary?.percent ?? 0,
  // Jurnal pada kelas-mapel yang tidak ditugaskan: tidak masuk hitungan realisasi.
  unassignedJournals: (data.unassigned_journals ?? []).map((item) => ({
    teacher: toTeacherRef(item.teacher),
    class: toClassRef(item.class),
    subject: toSubjectRef(item.subject),
    realizedHours: item.realized_hours ?? 0,
    meetings: item.meetings ?? 0,
  })),
})

/**
 * Rencana (JP per minggu × minggu efektif) dan JP jurnal guru yang login, sampai hari ini atau
 * akhir semester. `byAssignment`: per id penugasan.
 */
export async function getMyRealization({ semesterId } = {}) {
  const data =
    unwrap(await http.get(`${PATH}/me/realization`, { params: scoped({ semesterId }) })) ?? {}
  return {
    ...toRealization(data),
    byAssignment: Object.fromEntries(
      (data.items ?? []).map((item) => [item.assignment_id, toProgress(item)]),
    ),
  }
}

/** Laporan pengelola: semua guru. `until` (YYYY-MM-DD) bawaan hari ini, dibatasi akhir semester. */
export async function getRealization({ until, ...scope } = {}) {
  const params = scoped(scope, until ? { until } : {})
  const data = unwrap(await http.get(`${PATH}/realization`, { params })) ?? {}
  return {
    ...toRealization(data),
    items: (data.items ?? []).map((item) => ({
      ...toProgress(item),
      id: item.assignment_id,
      teacher: toTeacherRef(item.teacher),
      class: toClassRef(item.class),
      subject: toSubjectRef(item.subject),
      role: item.role,
      hoursPerWeek: item.hours_per_week,
    })),
    mismatches: (data.schedule_mismatches ?? []).map((item) => ({
      teacher: toTeacherRef(item.teacher),
      class: toClassRef(item.class),
      subject: toSubjectRef(item.subject),
      assignedHours: item.assigned_hours_per_week ?? 0,
      scheduledHours: item.scheduled_hours_per_week ?? 0,
      // unscheduled | under | over | unassigned
      status: item.status,
    })),
  }
}

// ---- Impor Excel ----

export const downloadImportTemplate = (scope = {}) =>
  download(`${PATH}/import/template`, scoped(scope), 'template-pembagian-tugas-mengajar.xlsx')

export const toImportReport = (data) => ({
  applied: Boolean(data.applied),
  total: data.total ?? 0,
  created: data.created ?? 0,
  failed: data.failed ?? 0,
  rows: (data.rows ?? []).map((row) => ({
    row: row.row,
    teacher: row.teacher ?? '',
    class: row.class ?? '',
    subject: row.subject ?? '',
    // created | failed
    status: row.status,
    message: row.message ?? '',
  })),
})

async function postImport(path, file, scope) {
  const form = new FormData()
  form.append('file', file)
  const res = await http.post(path, form, { params: scoped(scope), timeout: 180_000 })
  return toImportReport(unwrap(res) ?? {})
}

/** Hasil per baris sama dengan impor, tetapi tidak disimpan (boleh saat produk tidak aktif). */
export const previewImport = (file, scope = {}) => postImport(`${PATH}/import/preview`, file, scope)
/** Baris gagal tidak membatalkan baris lain. */
export const applyImport = (file, scope = {}) => postImport(`${PATH}/import`, file, scope)

// ---- Salin semester ----

const toCopySection = (data = {}) => ({
  copied: data.copied ?? 0,
  skipped: data.skipped ?? 0,
  items: (data.items ?? []).map((item) => ({
    teacher: item.teacher?.name ?? '',
    sourceClass: item.source_class ?? '',
    targetClass: item.target_class?.name ?? null,
    subject: item.subject?.name ?? '',
    hours: item.hours_per_week ?? 0,
    role: item.role ?? '',
    // copied | skipped
    status: item.status,
    reason: item.reason ?? null,
    message: item.message ?? '',
    dutyName: item.duty_name ?? '',
    equivalentHours: item.equivalent_hours ?? 0,
  })),
})

async function postCopy(path, { sourceSemesterId, includeDuties = true }, scope) {
  const body = { source_semester_id: sourceSemesterId, include_duties: includeDuties }
  const res = await http
    .post(path, body, { params: scoped(scope), timeout: 120_000 })
    .catch(rethrow)
  const data = unwrap(res) ?? {}
  return {
    source: toSemesterRef(data.source),
    target: toSemesterRef(data.target),
    crossYear: Boolean(data.cross_year),
    applied: Boolean(data.applied),
    unmappedClasses: data.unmapped_classes ?? [],
    assignments: toCopySection(data.assignments),
    duties: toCopySection(data.duties),
  }
}

export const previewCopy = (values, scope = {}) => postCopy(`${PATH}/copy/preview`, values, scope)
/** Semester tujuan = `scope.semesterId`. */
export const applyCopy = (values, scope = {}) => postCopy(`${PATH}/copy`, values, scope)

// ---- Lampiran SK ----

/** Isian kosong tidak dikirim: backend memakai pengaturan sekolah (tanggal: hari ini). */
export function toSkParams(values, scope = {}) {
  const params = scoped(scope, { format: values.format })
  if (values.skNumber) params.sk_number = values.skNumber
  if (values.skDate) params.sk_date = values.skDate
  if (values.principalName) params.principal_name = values.principalName
  if (values.principalNip) params.principal_nip = values.principalNip
  if (values.city) params.city = values.city
  return params
}

export const exportSk = (values, { semesterLabel, ...scope } = {}) =>
  download(
    `${PATH}/export/sk`,
    toSkParams(values, scope),
    exportName('sk-pembagian-tugas-mengajar', semesterLabel, values.format),
  )
