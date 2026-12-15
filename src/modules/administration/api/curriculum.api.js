// Endpoint /curriculum-allocations (struktur kurikulum: JP per minggu per tingkat × mapel).
import { http, unwrap } from '@/shared/api/http'
import { rethrow, scoped, toSubjectRef } from './shared'

export const toAllocation = (data) => ({
  id: data.id,
  gradeLevel: data.grade_level,
  subject: toSubjectRef(data.subject),
  hoursPerWeek: data.hours_per_week,
})

export async function listAllocations({ schoolId, academicYearId } = {}) {
  const params = scoped({ schoolId }, academicYearId ? { academic_year_id: academicYearId } : {})
  const res = await http.get('/curriculum-allocations', { params })
  return (unwrap(res)?.items ?? []).map(toAllocation)
}

/**
 * Simpan banyak alokasi (upsert, satu transaksi). `replaceGrades`: alokasi lain pada tingkat itu
 * yang tidak ada di `items` dihapus. Error per butir ada di `fieldErrors['items[i]…']`.
 */
export async function saveAllocations(
  { items, replaceGrades = [] },
  { schoolId, academicYearId } = {},
) {
  const body = {
    academic_year_id: academicYearId,
    items: items.map((item) => ({
      grade_level: item.gradeLevel,
      subject_id: item.subjectId,
      hours_per_week: item.hoursPerWeek,
    })),
  }
  if (replaceGrades.length) body.replace_grades = replaceGrades
  if (schoolId) body.school_id = schoolId
  const res = await http.post('/curriculum-allocations/bulk', body)
  const data = unwrap(res) ?? {}
  return { saved: data.saved ?? 0, removed: data.removed ?? 0 }
}

export async function deleteAllocation(id, { schoolId } = {}) {
  await http
    .delete(`/curriculum-allocations/${id}`, { params: scoped({ schoolId }) })
    .catch(rethrow)
}
