import {
  MENU_CALENDAR,
  MENU_DASHBOARD,
  MENU_ENTITLEMENTS,
  MENU_INVOICES,
  MENU_PAYMENT,
  MENU_PLANS,
  MENU_SCHOOLS,
} from './constants'

// Path sama dengan path menu backend (migrasi 000046, 000052, 000054) agar tampil di sidebar.
const page = (path, name, menuCode, title, component) => ({
  path: `/platform/${path}`,
  name,
  component,
  meta: { layout: 'dashboard', requiresAuth: true, menuCode, title },
})

export default [
  page(
    'dashboard',
    'platform-dashboard',
    MENU_DASHBOARD,
    'Dasbor Platform',
    () => import('./views/PlatformDashboardPage.vue'),
  ),
  page(
    'schools',
    'platform-schools',
    MENU_SCHOOLS,
    'Sekolah',
    () => import('./views/SchoolsPage.vue'),
  ),
  page(
    'schools/:id',
    'platform-school',
    MENU_SCHOOLS,
    'Detail Sekolah',
    () => import('./views/SchoolPage.vue'),
  ),
  page(
    'plans',
    'platform-plans',
    MENU_PLANS,
    'Paket & Harga',
    () => import('./views/PlansPage.vue'),
  ),
  page(
    'invoices',
    'platform-invoices',
    MENU_INVOICES,
    'Tagihan Sekolah',
    () => import('./views/InvoicesPage.vue'),
  ),
  page(
    'invoices/:id',
    'platform-invoice',
    MENU_INVOICES,
    'Detail Tagihan',
    () => import('./views/InvoicePage.vue'),
  ),
  page(
    'entitlements',
    'platform-entitlements',
    MENU_ENTITLEMENTS,
    'Langganan Sekolah',
    () => import('./views/EntitlementsPage.vue'),
  ),
  page(
    'payment-settings',
    'platform-payment-settings',
    MENU_PAYMENT,
    'Pengaturan Pembayaran',
    () => import('./views/PaymentSettingsPage.vue'),
  ),
  page(
    'exam-calendar',
    'platform-exam-calendar',
    MENU_CALENDAR,
    'Kalender Ujian',
    () => import('./views/ExamCalendarPage.vue'),
  ),
]
