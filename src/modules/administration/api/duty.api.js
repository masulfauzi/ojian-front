// Endpoint /duty-types (preset) dan /additional-duties (tugas tambahan guru per semester).
import { http, unwrap } from '@/shared/api/http'
import { rethrow, scoped, toTeacherRef } from './shared'

export const toDutyType = (data) => ({
  id: data.id,
  name: data.name,
  defaultEquivalentHours: data.default_equivalent_hours ?? 0,
  isActive: Boolean(data.is_active),
})

export async function listDutyTypes({ schoolId } = {}) {
  const res = await http.get('/duty-types', { params: scoped({ schoolId }) })
  return (unwrap(res) ?? []).map(toDutyType)
}

function dutyTypeBody(values, schoolId) {
  const body = {
    name: values.name,
    default_equivalent_hours: values.defaultEquivalentHours,
    is_active: values.isActive,
  }
  if (schoolId) body.school_id = schoolId
  return body
}

export async function createDutyType(values, { schoolId } = {}) {
  const res = await http.post('/duty-types', dutyTypeBody(values, schoolId)).catch(rethrow)
  return toDutyType(unwrap(res))
}

export async function updateDutyType(id, values, { schoolId } = {}) {
  const res = await http.put(`/duty-types/${id}`, dutyTypeBody(values, schoolId)).catch(rethrow)
  return toDutyType(unwrap(res))
}

export async function deleteDutyType(id, { schoolId } = {}) {
  await http.delete(`/duty-types/${id}`, { params: scoped({ schoolId }) })
}

export const toDuty = (data) => ({
  id: data.id,
  teacher: toTeacherRef(data.teacher),
  dutyTypeId: data.duty_type_id ?? null,
  name: data.name,
  equivalentHours: data.equivalent_hours ?? 0,
  notes: data.notes ?? '',
})

export async function listDuties({ teacherId, ...scope } = {}) {
  const params = scoped(scope, teacherId ? { teacher_id: teacherId } : {})
  const res = await http.get('/additional-duties', { params })
  return (unwrap(res)?.items ?? []).map(toDuty)
}

export async function createDuty(values, scope = {}) {
  const body = {
    teacher_id: values.teacherId,
    name: values.name,
    equivalent_hours: values.equivalentHours,
    notes: values.notes ?? '',
  }
  if (values.dutyTypeId) body.duty_type_id = values.dutyTypeId
  const res = await http.post('/additional-duties', body, { params: scoped(scope) }).catch(rethrow)
  return toDuty(unwrap(res))
}

/** Guru dan jenis tugas tidak dapat diubah. */
export async function updateDuty(id, values, { schoolId } = {}) {
  const body = {
    name: values.name,
    equivalent_hours: values.equivalentHours,
    notes: values.notes ?? '',
  }
  const res = await http
    .put(`/additional-duties/${id}`, body, { params: scoped({ schoolId }) })
    .catch(rethrow)
  return toDuty(unwrap(res))
}

export async function deleteDuty(id, { schoolId } = {}) {
  await http.delete(`/additional-duties/${id}`, { params: scoped({ schoolId }) })
}
