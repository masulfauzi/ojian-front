// Pilihan form jurnal dari pasangan kelas-mapel tugas mengajar guru ([{ class, subject }]).

/** Pilihan unik, urutan backend dipertahankan. */
const toOptions = (refs) =>
  [...new Map(refs.map((ref) => [ref.id, ref.name]))].map(([value, label]) => ({ value, label }))

export const assignedClasses = (pairs) => toOptions(pairs.map((p) => p.class))

/** Mapel yang diajar di kelas itu; tanpa kelas, semua mapel tugas mengajar. */
export const assignedSubjects = (pairs, classId) =>
  toOptions(pairs.filter((p) => !classId || p.class.id === classId).map((p) => p.subject))

/** Tanpa daftar tugas atau pilihan belum lengkap: tidak dinilai. */
export const isOutside = (pairs, classId, subjectId) =>
  Boolean(pairs.length && classId && subjectId) &&
  !pairs.some((p) => p.class.id === classId && p.subject.id === subjectId)
