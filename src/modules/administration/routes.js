import {
  MENU_ASSIGNMENTS,
  MENU_CURRICULUM,
  MENU_DUTIES,
  MENU_MINE,
  MENU_WORKLOAD,
  PRODUCT,
} from './constants'

// Path = path menu backend (migrasi 000048). `product`: banner read-only bila Administrasi
// belum aktif.
const page = (path, name, menuCode, title, component) => ({
  path,
  name,
  component,
  meta: { layout: 'dashboard', requiresAuth: true, product: PRODUCT, menuCode, title },
})

export default [
  page(
    '/curriculum-structure',
    'curriculum-structure',
    MENU_CURRICULUM,
    'Struktur Kurikulum',
    () => import('./views/CurriculumPage.vue'),
  ),
  page(
    '/teaching-assignments',
    'teaching-assignments',
    MENU_ASSIGNMENTS,
    'Pembagian Tugas Mengajar',
    () => import('./views/AssignmentsPage.vue'),
  ),
  page(
    '/additional-duties',
    'additional-duties',
    MENU_DUTIES,
    'Tugas Tambahan',
    () => import('./views/DutiesPage.vue'),
  ),
  page(
    '/workload-recap',
    'workload-recap',
    MENU_WORKLOAD,
    'Rekap Beban Mengajar',
    () => import('./views/WorkloadPage.vue'),
  ),
  page(
    '/my-teaching-load',
    'my-teaching-load',
    MENU_MINE,
    'Tugas Mengajar Saya',
    () => import('./views/MyTeachingLoadPage.vue'),
  ),
]
