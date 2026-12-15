const meta = (title) => ({
  layout: 'dashboard',
  requiresAuth: true,
  menuCode: 'billing',
  title,
})

export default [
  {
    // Sama dengan path menu backend (migrasi 000046) agar tampil di sidebar.
    path: '/billing',
    name: 'billing',
    component: () => import('./views/BillingPage.vue'),
    meta: meta('Langganan & Tagihan'),
  },
  {
    path: '/billing/invoices/:id',
    name: 'invoice-detail',
    component: () => import('./views/InvoiceDetailPage.vue'),
    meta: meta('Detail Invoice'),
  },
]
