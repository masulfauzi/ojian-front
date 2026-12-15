import { addDays, fromISODate } from '@/shared/utils/date'
import { formatDate } from '@/shared/utils/format'
import { fromZonedInput, toZonedISO } from '@/shared/utils/zonedTime'

const HOUR = 3600e3

/** Pukul `hour`.00 tanggal 'YYYY-MM-DD' di zona sekolah → ISO. */
function atHour(day, hour, tz) {
  const date = fromISODate(day)
  if (!date) return null
  date.setHours(hour)
  return fromZonedInput(date, tz)
}

/** Rentang waktu event [awal hari mulai, awal hari setelah selesai] (sama dengan backend). */
export function eventBounds(event) {
  return {
    from: Date.parse(atHour(event.startsOn, 0, event.timezone)),
    to: Date.parse(atHour(addDays(event.endsOn, 1), 0, event.timezone)),
  }
}

/** Apakah jadwal berada di dalam rentang event (zona waktu sekolah). */
export function withinEvent(startsAt, endsAt, event) {
  const { from, to } = eventBounds(event)
  return Date.parse(startsAt) >= from && Date.parse(endsAt) <= to
}

export const eventRangeText = (event) =>
  `${formatDate(event.startsOn)} s.d. ${formatDate(event.endsOn)}`

/**
 * Usulan waktu jadwal baru: pukul 07.00 (2 jam) pada hari `offsetDays` dari sekarang, digeser ke
 * dalam rentang event.
 */
export function suggestWindow(event, { now = Date.now(), offsetDays = 1 } = {}) {
  const tz = event.timezone
  const today = toZonedISO(now, tz).slice(0, 10)
  let day = addDays(today, offsetDays)
  if (day < event.startsOn) day = event.startsOn
  if (day > event.endsOn) day = event.endsOn
  const startsAt = atHour(day, 7, tz)
  return { startsAt, endsAt: toZonedISO(Date.parse(startsAt) + 2 * HOUR, tz) }
}
