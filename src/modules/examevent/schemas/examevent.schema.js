import { dateField, z } from '@/shared/schemas/common'
import { addDays } from '@/shared/utils/date'
import { formatDate } from '@/shared/utils/format'
import { EVENT_CATEGORIES, MAX_EVENT_DAYS } from '../constants'

/** Tanggal selesai paling akhir untuk `startsOn` (31 hari inklusif). */
export const lastAllowedDay = (startsOn) => addDays(startsOn, MAX_EVENT_DAYS - 1)

/**
 * Skema event ujian. Tanggal 'YYYY-MM-DD' sehingga bisa dibandingkan sebagai string.
 *
 * @param {(semesterId: string) => { startDate: string, endDate: string } | null} semesterOf
 * @param {{ original?: () => { startsOn: string, endsOn: string } | null }} options `original`:
 *   event yang sudah diajukan; bila tanggalnya tidak diubah, aturan tanggal dilewati (sama dengan
 *   backend, mis. event legacy yang lebih dari 31 hari tetap bisa diganti namanya).
 */
export const eventSchema = (semesterOf = () => null, { original = () => null } = {}) =>
  z
    .object({
      name: z.string().trim().min(3).max(200),
      category: z.enum(EVENT_CATEGORIES.map((c) => c.value)),
      semesterId: z.string().min(1),
      startsOn: dateField(),
      endsOn: dateField(),
      classIds: z.array(z.string()).max(300),
    })
    .superRefine((v, ctx) => {
      const fail = (path, message) =>
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })

      const before = original()
      if (before && before.startsOn === v.startsOn && before.endsOn === v.endsOn) return

      if (v.endsOn < v.startsOn) fail('endsOn', 'tidak boleh sebelum tanggal mulai')
      else if (v.endsOn > lastAllowedDay(v.startsOn))
        fail('endsOn', `rentang event maksimal ${MAX_EVENT_DAYS} hari`)

      const semester = semesterOf(v.semesterId)
      if (!semester) return
      const range = `${formatDate(semester.startDate)} s.d. ${formatDate(semester.endDate)}`
      if (v.startsOn < semester.startDate || v.startsOn > semester.endDate)
        fail('startsOn', `harus di dalam semester (${range})`)
      if (v.endsOn > semester.endDate) fail('endsOn', `harus di dalam semester (${range})`)
    })

export const emptyEvent = () => ({
  name: '',
  category: null,
  semesterId: null,
  startsOn: '',
  endsOn: '',
  classIds: [],
})
