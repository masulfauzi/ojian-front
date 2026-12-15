import { PRODUCT_ADMIN } from '@/modules/billing'

export const PRODUCT = PRODUCT_ADMIN

// Kode menu backend (migrasi 000048) = dasar hak akses.
export const MENU_CURRICULUM = 'curriculum_structure'
export const MENU_ASSIGNMENTS = 'teaching_assignments'
export const MENU_DUTIES = 'additional_duties'
export const MENU_WORKLOAD = 'workload_recap'
export const MENU_MINE = 'my_teaching_load'

/** Batas JP per minggu untuk alokasi dan tugas mengajar. */
export const MIN_HOURS = 1
export const MAX_HOURS = 40
export const MAX_GRADE = 13

/** Batas berkas impor (backend: .xlsx, 5 MB, 2000 baris). */
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024

export const ROLE_MAIN = 'main'
export const ROLE_TEAM = 'team'
export const ROLE_OPTIONS = [
  { value: ROLE_MAIN, label: 'Guru utama' },
  { value: ROLE_TEAM, label: 'Team teaching' },
]
export const roleLabel = (role) => ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role

// Status mapel-kelas (teachingassignment.Pair*).
export const PAIR_COMPLETE = 'complete'
export const PAIR_UNASSIGNED = 'unassigned'
export const PAIR_UNDER = 'under'
export const PAIR_OVER = 'over'
export const PAIR_NO_ALLOCATION = 'no_allocation'

/** Urutan = urutan legenda dan ringkasan. Setiap status punya teks dan ikon, bukan hanya warna. */
export const PAIR_STATUSES = [
  { value: PAIR_COMPLETE, label: 'Pas', icon: 'pi pi-check-circle', severity: 'success' },
  { value: PAIR_UNASSIGNED, label: 'Belum ada guru', icon: 'pi pi-user-plus', severity: 'danger' },
  { value: PAIR_UNDER, label: 'Kurang', icon: 'pi pi-arrow-down', severity: 'warn' },
  { value: PAIR_OVER, label: 'Lebih', icon: 'pi pi-arrow-up', severity: 'danger' },
  {
    value: PAIR_NO_ALLOCATION,
    label: 'Tanpa alokasi',
    icon: 'pi pi-question-circle',
    severity: 'info',
  },
]

// Status beban guru terhadap ambang sekolah.
export const LOAD_STATUSES = [
  { value: 'below', label: 'Di bawah ambang', icon: 'pi pi-arrow-down', severity: 'warn' },
  { value: 'ok', label: 'Sesuai', icon: 'pi pi-check', severity: 'success' },
  { value: 'above', label: 'Di atas ambang', icon: 'pi pi-arrow-up', severity: 'danger' },
]

// Jadwal mengajar terhadap tugas mengajar (teachingassignment.Schedule*).
export const SCHEDULE_STATUSES = [
  { value: 'match', label: 'Sesuai', icon: 'pi pi-check', severity: 'success' },
  { value: 'unscheduled', label: 'Belum dijadwalkan', icon: 'pi pi-calendar', severity: 'danger' },
  { value: 'under', label: 'Jadwal kurang', icon: 'pi pi-arrow-down', severity: 'warn' },
  { value: 'over', label: 'Jadwal lebih', icon: 'pi pi-arrow-up', severity: 'warn' },
  { value: 'unassigned', label: 'Tanpa tugas', icon: 'pi pi-question-circle', severity: 'info' },
]

/** Alasan butir dilewati saat menyalin semester (`CopyItem.reason`). */
export const SKIP_REASONS = {
  class_unmapped: 'Kelas tidak ada di tahun tujuan',
  exists: 'Sudah ada',
  main_exists: 'Guru utama sudah ada',
  teacher_inactive: 'Guru tidak aktif',
  subject_inactive: 'Mapel nonaktif',
  allocation_exceeded: 'Melebihi alokasi JP',
  invalid: 'Tidak valid',
}
