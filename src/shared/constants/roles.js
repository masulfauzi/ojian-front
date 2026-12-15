// Kode role sistem (seed backend). Role kustom sekolah dibuat lewat modul role, jadi daftar
// role lengkap selalu diambil dari API; konstanta ini hanya untuk aturan khusus role sistem.
export const ROLE_SUPER_ADMIN = 'super_admin'
export const ROLE_SCHOOL_ADMIN = 'school_admin'
export const ROLE_TEACHER = 'teacher'
export const ROLE_STUDENT = 'student'
export const ROLE_PRINCIPAL = 'principal'
export const ROLE_VICE_PRINCIPAL_CURRICULUM = 'vice_principal_curriculum'

export const SYSTEM_ROLE_CODES = [
  ROLE_SUPER_ADMIN,
  ROLE_SCHOOL_ADMIN,
  ROLE_TEACHER,
  ROLE_STUDENT,
  ROLE_PRINCIPAL,
  ROLE_VICE_PRINCIPAL_CURRICULUM,
]

const ROLE_LABELS = {
  [ROLE_SUPER_ADMIN]: 'Super admin platform',
  [ROLE_SCHOOL_ADMIN]: 'Admin sekolah',
  [ROLE_TEACHER]: 'Guru',
  [ROLE_STUDENT]: 'Siswa',
  [ROLE_PRINCIPAL]: 'Kepala Sekolah',
  [ROLE_VICE_PRINCIPAL_CURRICULUM]: 'Wakasek Kurikulum',
}

/** Nama role sistem dari kodenya; kode lain (role kustom) dikembalikan apa adanya. */
export const systemRoleLabel = (code) => ROLE_LABELS[code] ?? code
