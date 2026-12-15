import { PENDING, REVISION, statusInfo } from '../constants'

/** Guru masih bisa mengubah berkas dan mengajukan. */
export const isEditable = (status) => status === PENDING || status === REVISION

/** Tampilan status; pending dibedakan antara belum ada berkas dan draf yang belum diajukan. */
export function statusView({ status, fileCount = 0 }) {
  if (status === PENDING && !fileCount)
    return { label: 'Belum dikumpulkan', icon: 'pi pi-circle', severity: 'secondary' }
  return statusInfo(status) ?? { label: status, icon: '', severity: 'secondary' }
}

/** Perangkat milik pengguna ini: ia tidak boleh memverifikasinya. */
export const isOwn = (submission, userId) => Boolean(userId) && submission.teacher.id === userId

/** "Matematika · Tingkat 10" atau "Matematika · X-1" (satuan per kelas). */
export const targetLabel = ({ subject, gradeLevel, class: classroom }) =>
  `${subject.name} · ${classroom ? classroom.name : `Tingkat ${gradeLevel}`}`

/** Kewajiban dikelompokkan per mapel dan tingkat, urutan backend dipertahankan. */
export function groupObligations(items) {
  const groups = new Map()
  for (const item of items) {
    const key = `${item.subject.id}:${item.gradeLevel}`
    if (!groups.has(key))
      groups.set(key, {
        key,
        subject: item.subject,
        gradeLevel: item.gradeLevel,
        classes: [],
        items: [],
      })
    const group = groups.get(key)
    for (const name of item.class ? [item.class.name] : item.classes)
      if (!group.classes.includes(name)) group.classes.push(name)
    group.items.push(item)
  }
  return [...groups.values()]
}
