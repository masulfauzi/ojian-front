// Grid struktur kurikulum: isian JP per tingkat × mapel sebagai teks, dibandingkan dengan data
// tersimpan untuk mengetahui perubahan dan menyusun payload simpan.
import { MAX_HOURS, MIN_HOURS } from '../constants'

export const cellKey = (gradeLevel, subjectId) => `${gradeLevel}:${subjectId}`

/** Alokasi dari API → { [key]: { id, gradeLevel, subjectId, hours } }. */
export const savedCells = (allocations) =>
  Object.fromEntries(
    allocations.map((a) => [
      cellKey(a.gradeLevel, a.subject.id),
      { id: a.id, gradeLevel: a.gradeLevel, subjectId: a.subject.id, hours: a.hoursPerWeek },
    ]),
  )

/** Isian awal grid: { [key]: '4' }. */
export const draftOf = (saved) =>
  Object.fromEntries(Object.entries(saved).map(([key, cell]) => [key, String(cell.hours)]))

/** Teks isian → { hours } (null = tanpa alokasi; 0 dianggap kosong) atau { error }. */
export function parseHours(text) {
  const value = String(text ?? '').trim()
  if (value === '' || /^0+$/.test(value)) return { hours: null }
  if (!/^\d+$/.test(value) || Number(value) < MIN_HOURS || Number(value) > MAX_HOURS) {
    return { hours: null, error: `bilangan bulat ${MIN_HOURS}–${MAX_HOURS}` }
  }
  return { hours: Number(value) }
}

/**
 * Perubahan grid terhadap data tersimpan.
 * @returns {{ changed: object[], removed: object[], invalid: Record<string, string>, count: number, dirty: boolean }}
 */
export function diffGrid(saved, draft) {
  const changed = []
  const removed = []
  const invalid = {}
  for (const key of new Set([...Object.keys(saved), ...Object.keys(draft)])) {
    const { hours, error } = parseHours(draft[key])
    if (error) {
      invalid[key] = error
      continue
    }
    const before = saved[key]
    if (hours === (before?.hours ?? null)) continue
    if (hours === null) {
      removed.push(before)
      continue
    }
    const split = key.indexOf(':')
    changed.push({
      gradeLevel: Number(key.slice(0, split)),
      subjectId: key.slice(split + 1),
      hoursPerWeek: hours,
    })
  }
  const count = changed.length + removed.length + Object.keys(invalid).length
  return { changed, removed, invalid, count, dirty: count > 0 }
}

/**
 * Payload simpan. Yang berubah dikirim lewat bulk. Tingkat yang alokasinya ada yang dihapus
 * dikirim lengkap dengan `replaceGrades` sehingga simpan dan hapus terjadi dalam satu transaksi.
 * Bulk menolak daftar kosong dan mapel nonaktif; untuk tingkat seperti itu alokasi dihapus satu
 * per satu (`deletes`).
 *
 * @param {Set<string>} inactive id mapel nonaktif
 */
export function buildSavePlan(saved, draft, inactive = new Set()) {
  const { changed, removed } = diffGrid(saved, draft)
  const items = new Map(changed.map((c) => [cellKey(c.gradeLevel, c.subjectId), c]))
  const replaceGrades = []
  const deletes = []
  for (const grade of new Set(removed.map((r) => r.gradeLevel))) {
    const kept = Object.entries(draft).flatMap(([key, text]) => {
      const { hours } = parseHours(text)
      const split = key.indexOf(':')
      return hours !== null && Number(key.slice(0, split)) === grade
        ? [{ gradeLevel: grade, subjectId: key.slice(split + 1), hoursPerWeek: hours }]
        : []
    })
    if (!kept.length || kept.some((item) => inactive.has(item.subjectId))) {
      deletes.push(...removed.filter((r) => r.gradeLevel === grade).map((r) => r.id))
      continue
    }
    replaceGrades.push(grade)
    for (const item of kept) items.set(cellKey(grade, item.subjectId), item)
  }
  return { bulk: items.size ? { items: [...items.values()], replaceGrades } : null, deletes }
}

/** Error `items[i]…` dari bulk → { [key]: pesan } pada sel grid. */
export function bulkErrors(fieldErrors, items) {
  const out = {}
  for (const [field, message] of Object.entries(fieldErrors ?? {})) {
    const item = items[Number(/^items\[(\d+)\]/i.exec(field)?.[1] ?? -1)]
    if (item) out[cellKey(item.gradeLevel, item.subjectId)] = message
  }
  return out
}

/** Total JP per minggu satu tingkat (isian tidak valid diabaikan). */
export const gradeTotal = (draft, gradeLevel) =>
  Object.entries(draft).reduce(
    (sum, [key, text]) =>
      key.startsWith(`${gradeLevel}:`) ? sum + (parseHours(text).hours ?? 0) : sum,
    0,
  )
