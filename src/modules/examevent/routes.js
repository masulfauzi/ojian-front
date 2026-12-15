const meta = (title, extra = {}) => ({
  layout: 'dashboard',
  requiresAuth: true,
  menuCode: 'exam_events',
  title,
  ...extra,
})

export default [
  {
    // Sama dengan path menu backend (migrasi 000044) agar tampil di sidebar.
    path: '/exam-events',
    name: 'exam-events',
    component: () => import('./views/EventListPage.vue'),
    meta: meta('Event Ujian'),
  },
  {
    path: '/exam-events/new',
    name: 'exam-event-new',
    component: () => import('./views/EventFormPage.vue'),
    meta: meta('Buat Event Ujian', { action: 'create' }),
  },
  {
    path: '/exam-events/:id',
    name: 'exam-event-detail',
    component: () => import('./views/EventDetailPage.vue'),
    meta: meta('Detail Event Ujian'),
  },
  {
    path: '/exam-events/:id/edit',
    name: 'exam-event-edit',
    component: () => import('./views/EventFormPage.vue'),
    meta: meta('Ubah Event Ujian', { action: 'update' }),
  },
]
