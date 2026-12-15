import { formatNumber } from '@/shared/utils/format'

/** 1030000 → "Rp1.030.000". */
export const formatRupiah = (value) => `Rp${formatNumber(value ?? 0)}`

/**
 * Rincian tagihan saat event draft diajukan: siswa aktif kelas sasaran × harga berlaku. Jatah trial
 * (event pertama sekolah baru, peserta ≤ batas) membuat tagihan Rp0 dan event langsung aktif.
 *
 * @param {object} summary `event.summary`
 * @param {{ maxParticipants: number } | null} trial jatah trial yang belum dipakai
 */
export function submitBill(summary, trial = null) {
  const participants = summary?.activeStudents ?? 0
  const price = summary?.pricePerParticipant ?? 0
  const isTrial = Boolean(trial) && participants > 0 && participants <= trial.maxParticipants
  return {
    participants,
    price,
    subtotal: participants * price,
    isTrial,
    // Trial tersedia tetapi peserta melebihi batas: tetap ditagih penuh, jatah tidak terpakai.
    trialExceeded: Boolean(trial) && participants > trial.maxParticipants,
    trialLimit: trial?.maxParticipants ?? null,
    total: isTrial ? 0 : participants * price,
  }
}
