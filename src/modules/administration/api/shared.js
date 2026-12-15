// Pemetaan bersama kontrak modul backend `teachingassignment` (Swagger: Struktur Kurikulum,
// Pembagian Tugas Mengajar, Tugas Tambahan, Beban Mengajar).
import { http } from '@/shared/api/http'
import { readBlobError, remapFieldErrors } from '@/shared/api/errors'
import { filenameFromDisposition } from '@/shared/utils/download'

const FIELD_MAP = {
  teacher_id: 'teacherId',
  class_id: 'classId',
  subject_id: 'subjectId',
  hours_per_week: 'hoursPerWeek',
  duty_type_id: 'dutyTypeId',
  equivalent_hours: 'equivalentHours',
  default_equivalent_hours: 'defaultEquivalentHours',
  source_semester_id: 'sourceSemesterId',
  min_weekly_hours: 'minWeeklyHours',
  max_weekly_hours: 'maxWeeklyHours',
  principal_name: 'principalName',
  principal_nip: 'principalNip',
  sk_city: 'skCity',
  sk_number: 'skNumber',
  sk_date: 'skDate',
}

export const rethrow = (error) => {
  throw remapFieldErrors(error, FIELD_MAP)
}

/** Query bersama: sekolah (pengguna platform) dan semester kerja (kosong = semester aktif). */
export function scoped({ schoolId, semesterId } = {}, params = {}) {
  const out = { ...params }
  if (schoolId) out.school_id = schoolId
  if (semesterId) out.semester_id = semesterId
  return out
}

export const toSemesterRef = (data) =>
  data ? { id: data.id, term: data.term, academicYear: data.academic_year ?? '' } : null

export const toSubjectRef = (data) => ({ id: data.id, code: data.code ?? '', name: data.name })
export const toTeacherRef = (data) => ({
  id: data.id,
  name: data.name,
  username: data.username ?? '',
})
export const toClassRef = (data) => ({
  id: data.id,
  name: data.name,
  gradeLevel: data.grade_level,
})

/**
 * Unduh berkas sebagai `{ blob, filename }`. Backend belum membuka header Content-Disposition
 * lewat CORS, jadi `fallback` adalah nama yang biasanya terlihat pengguna.
 */
export async function download(path, params, fallback) {
  try {
    const res = await http.get(path, { params, responseType: 'blob', timeout: 120_000 })
    return {
      blob: res.data,
      filename: filenameFromDisposition(res.headers?.['content-disposition'], fallback),
    }
  } catch (error) {
    return rethrow(await readBlobError(error))
  }
}

/** 'Ganjil 2026/2027' → 'ganjil-2026-2027' untuk nama berkas. */
export const slug = (text) =>
  String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** Nama berkas `<awalan>_<semester>.<ekstensi>`. */
export const exportName = (prefix, semesterLabel, ext) =>
  `${[prefix, slug(semesterLabel)].filter(Boolean).join('_')}.${ext}`
