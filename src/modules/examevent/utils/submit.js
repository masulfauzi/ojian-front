import { toISODate } from '@/shared/utils/date'
import { toZonedInput } from '@/shared/utils/zonedTime'

/** Tanggal hari ini ('YYYY-MM-DD') di zona waktu sekolah. */
export const todayIn = (timezone, now = Date.now()) => toISODate(toZonedInput(now, timezone))

/** Alasan event draft belum bisa diajukan (aturan yang sama dengan backend). */
export function submitBlockers(event, now = Date.now()) {
  const list = []
  if (event.startsOn < todayIn(event.timezone, now))
    list.push('Tanggal mulai sudah lewat; ubah tanggal event terlebih dahulu.')
  if (!event.classes.length) list.push('Pilih minimal satu kelas sasaran terlebih dahulu.')
  else if (!event.summary?.activeStudents)
    list.push('Kelas sasaran belum memiliki siswa aktif pada semester event.')
  return list
}
