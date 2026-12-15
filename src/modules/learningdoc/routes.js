import { MENU_MINE, MENU_RECAP, MENU_REVIEW, MENU_TYPES, PRODUCT } from './constants'

// Path = path menu backend (migrasi 000050). `product`: banner read-only bila Administrasi
// belum aktif.
const page = (path, menuCode, title, component) => ({
  path,
  name: path.slice(1),
  component,
  meta: { layout: 'dashboard', requiresAuth: true, product: PRODUCT, menuCode, title },
})

export default [
  page(
    '/learning-doc-types',
    MENU_TYPES,
    'Jenis Perangkat',
    () => import('./views/DocTypesPage.vue'),
  ),
  page('/my-learning-docs', MENU_MINE, 'Perangkat Saya', () => import('./views/MyDocsPage.vue')),
  page(
    '/learning-doc-review',
    MENU_REVIEW,
    'Verifikasi Perangkat',
    () => import('./views/ReviewPage.vue'),
  ),
  page(
    '/learning-doc-recap',
    MENU_RECAP,
    'Rekap Kelengkapan',
    () => import('./views/RecapPage.vue'),
  ),
]
