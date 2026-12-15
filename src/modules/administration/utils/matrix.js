import { PAIR_NO_ALLOCATION, PAIR_OVER, PAIR_STATUSES, PAIR_UNDER, ROLE_MAIN } from '../constants'

const EMPTY = { label: 'Tidak diajarkan', icon: 'pi pi-minus', severity: 'secondary' }

export const pairStatus = (status) => PAIR_STATUSES.find((s) => s.value === status) ?? EMPTY

/** Teks status satu mapel-kelas, mis. "Kurang 2 JP". */
export function pairLabel({ status, allocated, assigned }) {
  const { label } = pairStatus(status)
  return status === PAIR_UNDER || status === PAIR_OVER
    ? `${label} ${Math.abs(assigned - allocated)} JP`
    : label
}

/** "2/4 JP"; tanpa alokasi cukup "2 JP". */
export const pairHours = ({ status, allocated, assigned }) =>
  status === PAIR_NO_ALLOCATION || allocated === null
    ? `${assigned} JP`
    : `${assigned}/${allocated} JP`

/** Sisa JP yang masih bisa dibagi; null bila mapel tidak punya alokasi. */
export const remainingHours = ({ allocated, assigned }) =>
  allocated === null ? null : Math.max(0, allocated - assigned)

const emptyCell = (classId, subjectId) => ({
  classId,
  subjectId,
  allocated: null,
  assigned: 0,
  status: null,
  teachers: [],
})

/**
 * Baris matriks (kelas) dengan sel lengkap untuk setiap mapel. Backend hanya mengirim sel yang
 * punya alokasi atau guru; sisanya menjadi sel kosong (`status` null).
 */
export function matrixRows({ classes, subjects, cells }) {
  const byPair = new Map(cells.map((cell) => [`${cell.classId}:${cell.subjectId}`, cell]))
  return classes.map((classroom) => ({
    ...classroom,
    cells: subjects.map(
      (subject) =>
        byPair.get(`${classroom.id}:${subject.id}`) ?? emptyCell(classroom.id, subject.id),
    ),
  }))
}

/** Teks lengkap sel untuk pembaca layar. */
export function cellAria(cell, className, subjectName) {
  const teachers = cell.teachers.map(
    (t) => `${t.name} ${t.hours} JP${t.role === ROLE_MAIN ? '' : ' (tim)'}`,
  )
  const hours = cell.status ? `, ${pairHours(cell)}` : ''
  return `${subjectName} ${className}: ${pairLabel(cell)}${hours}${
    teachers.length ? `. ${teachers.join(', ')}` : ''
  }`
}
