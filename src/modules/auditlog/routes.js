// Path sama dengan path menu backend (migrasi 000052) agar tampil di sidebar.
const meta = (menuCode) => ({
  layout: 'dashboard',
  requiresAuth: true,
  menuCode,
  title: 'Audit Log',
})

export default [
  {
    path: '/platform/audit-logs',
    name: 'platform-audit-logs',
    component: () => import('./views/PlatformAuditPage.vue'),
    meta: meta('platform_audit_logs'),
  },
  {
    path: '/audit-logs',
    name: 'audit-logs',
    component: () => import('./views/SchoolAuditPage.vue'),
    meta: meta('audit_logs'),
  },
]
