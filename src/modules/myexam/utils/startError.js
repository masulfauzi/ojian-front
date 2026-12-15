import { EXAM_EVENT_NOT_ACTIVE } from '@/shared/api/errorCodes'

export const EVENT_NOT_ACTIVE_MESSAGE =
  'Ujian tidak dapat dimulai karena event ujian sekolah belum aktif atau sudah ditutup. Hubungi pengawas atau admin sekolah.'

/**
 * Event ujian tidak aktif/sudah ditutup. Endpoint start membalas 400 tanpa kode khusus
 * ("Event ujian tidak aktif; …"), jadi selain kode, pesannya juga dikenali.
 */
export const isEventNotActive = (error) =>
  error?.code === EXAM_EVENT_NOT_ACTIVE ||
  (error?.status === 400 && /^event ujian tidak aktif/i.test(error?.message ?? ''))

/** Pesan untuk siswa saat mulai ujian ditolak. */
export function startErrorMessage(error) {
  if (error?.fieldErrors?.token) return error.fieldErrors.token
  if (isEventNotActive(error)) return EVENT_NOT_ACTIVE_MESSAGE
  if (error?.status === 429) return 'Terlalu banyak percobaan token salah. Tunggu satu menit.'
  return error?.message ?? 'Ujian tidak dapat dimulai'
}
