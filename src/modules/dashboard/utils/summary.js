import { PAIR_UNASSIGNED, PAIR_UNDER } from '@/modules/administration'

/**
 * Mapel-kelas yang JP-nya belum terpenuhi, dari laporan `getValidation`: yang belum punya guru
 * lebih dulu. `missingHours` = jumlah JP alokasi yang belum terbagi.
 */
export function shortages(report) {
  const of = (status) => report.items.filter((item) => item.status === status)
  const items = [...of(PAIR_UNASSIGNED), ...of(PAIR_UNDER)]
  return {
    pairs: report.summary.pairs,
    unassigned: report.summary.unassigned,
    under: report.summary.under,
    unassignedItems: of(PAIR_UNASSIGNED),
    items,
    missingHours: items.reduce((sum, i) => sum + Math.max(0, (i.allocated ?? 0) - i.assigned), 0),
  }
}

/**
 * Bulan ('YYYY-MM') untuk filter Rekap Jurnal bila masih di dalam semester, kosong bila tidak
 * (semester sudah lewat atau belum mulai): halaman rekap hanya mengenal bulan di dalam semester.
 */
export const monthInSemester = (semester, month) =>
  semester.startDate?.slice(0, 7) <= month && month <= semester.endDate?.slice(0, 7) ? month : ''
