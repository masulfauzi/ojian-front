// Kode error domain → field form. Pesannya selalu dari backend.
const FIELDS = {
  ALLOCATION_EXCEEDED: 'hoursPerWeek',
  MAIN_TEACHER_EXISTS: 'role',
  ASSIGNMENT_EXISTS: 'teacherId',
  NOT_A_TEACHER: 'teacherId',
  CLASS_NOT_IN_SEMESTER: 'classId',
  SUBJECT_NOT_USABLE: 'subjectId',
  DUTY_EXISTS: 'name',
}

const fieldForCode = (error) => FIELDS[error?.code] ?? null

/** Opsi `useServerErrors` untuk form modul ini (409 dan 422). */
export const domainErrors = { statusFields: { 409: fieldForCode, 422: fieldForCode } }
