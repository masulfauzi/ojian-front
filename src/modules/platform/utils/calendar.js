import { toISODate } from '@/shared/utils/date'
import { wallClock } from '@/shared/utils/zonedTime'

/** Hari pertama dan terakhir bulan 'YYYY-MM' untuk parameter `from`/`to`. */
export function monthRange(month) {
  const [y, m] = month.split('-').map(Number)
  return { from: `${month}-01`, to: toISODate(new Date(y, m, 0)) }
}

/** Event yang berlangsung pada tanggal `date` ('YYYY-MM-DD'; mulai dan selesai ikut dihitung). */
export const eventsOn = (events, date) =>
  events.filter((e) => e.startsOn <= date && date <= e.endsOn)

/**
 * Sel kalender satu bulan (Senin di kolom pertama): `{ date, day, events, load }`, atau null untuk
 * sel di luar bulan.
 */
export function calendarCells(month, events, days) {
  const [y, m] = month.split('-').map(Number)
  const loads = new Map(days.map((d) => [d.date, d]))
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const cells = Array.from({ length: lead }, () => null)
  for (let day = 1; day <= new Date(y, m, 0).getDate(); day += 1) {
    const date = toISODate(new Date(y, m - 1, day))
    cells.push({ date, day, events: eventsOn(events, date), load: loads.get(date) ?? null })
  }
  while (cells.length % 7) cells.push(null)
  return cells
}

/** Tingkat warna 0–4 relatif terhadap beban terbesar. */
export const loadLevel = (value, max) => (value > 0 && max > 0 ? Math.ceil((value / max) * 4) : 0)

/**
 * Tabel beban hari × jam (zona `tz`): hanya hari yang punya jadwal, dan kolom dari jam berbeban
 * paling awal sampai paling akhir. Jam tanpa beban bernilai 0.
 */
export function loadGrid(days, tz) {
  const busy = days.filter((d) => d.hours.length)
  const parsed = busy.map((d) => ({
    day: d,
    byHour: new Map(d.hours.map((h) => [wallClock(Date.parse(h.hour), tz).hour, h.participants])),
  }))
  const all = parsed.flatMap((row) => [...row.byHour.keys()])
  if (!all.length) return { hours: [], rows: [], max: 0 }
  const first = Math.min(...all)
  const hours = Array.from({ length: Math.max(...all) - first + 1 }, (_, i) => first + i)
  return {
    hours,
    max: Math.max(...busy.map((d) => d.peakConcurrent)),
    rows: parsed.map(({ day, byHour }) => ({
      date: day.date,
      peak: day.peakConcurrent,
      cells: hours.map((hour) => byHour.get(hour) ?? 0),
    })),
  }
}
