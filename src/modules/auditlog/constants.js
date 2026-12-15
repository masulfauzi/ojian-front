// Aksi yang dicatat backend (pencarian `audit.Entry` di internal/modules), dikelompokkan per entitas.
export const ENTITIES = [
  {
    value: 'impersonation',
    label: 'Masuk sebagai admin',
    actions: {
      'impersonation.start': 'Mulai masuk sebagai admin sekolah',
      'impersonation.request': 'Perubahan selama masuk sebagai admin',
      'impersonation.stop': 'Selesai masuk sebagai admin sekolah',
    },
  },
  {
    value: 'school',
    label: 'Sekolah',
    actions: {
      'school.activate': 'Aktifkan sekolah',
      'school.deactivate': 'Nonaktifkan sekolah',
    },
  },
  {
    value: 'invoice',
    label: 'Invoice',
    actions: {
      'invoice.mark_paid': 'Tandai invoice lunas',
      'invoice.void': 'Batalkan invoice',
    },
  },
  {
    value: 'entitlement',
    label: 'Langganan',
    actions: {
      'entitlement.grant': 'Beri langganan manual',
      'entitlement.cancel': 'Cabut langganan',
    },
  },
  {
    value: 'plan',
    label: 'Paket harga',
    actions: {
      'plan.create': 'Tambah paket',
      'plan.update': 'Ubah paket',
      'plan.delete': 'Hapus paket',
    },
  },
  {
    value: 'payment_instructions',
    label: 'Instruksi pembayaran',
    actions: { 'payment_instructions.update': 'Ubah instruksi pembayaran' },
  },
  {
    value: 'role',
    label: 'Role',
    actions: {
      'role.create': 'Tambah role',
      'role.update': 'Ubah role',
      'role.delete': 'Hapus role',
      'role.permissions_update': 'Ubah hak akses role',
    },
  },
  {
    value: 'user',
    label: 'Pengguna',
    actions: { 'user.access_update': 'Ubah akses pengguna' },
  },
  {
    value: 'teaching_assignment',
    label: 'Tugas mengajar',
    actions: {
      'teaching_assignment.create': 'Tambah tugas mengajar',
      'teaching_assignment.update': 'Ubah tugas mengajar',
      'teaching_assignment.delete': 'Hapus tugas mengajar',
    },
  },
  {
    value: 'learning_doc_submission',
    label: 'Perangkat pembelajaran',
    actions: {
      'learning_doc_submission.approve': 'Terima perangkat',
      'learning_doc_submission.revision': 'Minta revisi perangkat',
      'learning_doc_submission.reopen': 'Buka ulang perangkat',
    },
  },
  {
    value: 'exam_event',
    label: 'Event ujian',
    actions: {
      'exam_event.submit': 'Ajukan event ujian',
      'exam_event.activate': 'Event ujian aktif',
      'exam_event.cancel': 'Batalkan event ujian',
      'exam_event.close': 'Event ujian selesai',
    },
  },
  {
    value: 'exam_schedule',
    label: 'Jadwal ujian',
    actions: {
      'exam_schedule.publish': 'Terbitkan jadwal ujian',
      'exam_schedule.cancel': 'Batalkan jadwal ujian',
      'exam_schedule.publish_results': 'Umumkan hasil ujian',
    },
  },
  {
    value: 'attempt',
    label: 'Pengerjaan ujian',
    actions: {
      'attempt.void': 'Batalkan pengerjaan',
      'answer.score': 'Ubah nilai jawaban',
    },
  },
  {
    value: 'exam_question',
    label: 'Soal ujian',
    actions: { 'exam_question.regrade': 'Nilai ulang soal' },
  },
]

const ACTION_LABELS = Object.assign({}, ...ENTITIES.map((e) => e.actions))

/** Aksi yang belum dikenal (backend lebih baru) tampil dengan kodenya. */
export const actionLabel = (action) => ACTION_LABELS[action] ?? action
export const entityLabel = (type) => ENTITIES.find((e) => e.value === type)?.label ?? type

/** Pilihan filter aksi; dibatasi ke satu entitas bila dipilih. */
export const actionOptions = (entityType) =>
  ENTITIES.filter((e) => !entityType || e.value === entityType).flatMap((e) =>
    Object.entries(e.actions).map(([value, label]) => ({ value, label })),
  )

/** Aksi yang hanya terjadi di tingkat platform (tanpa sekolah): tidak ada di audit log sekolah. */
export const PLATFORM_ENTITIES = ['plan', 'payment_instructions']

const ROLES = {
  super_admin: 'Super admin platform',
  school_admin: 'Admin sekolah',
  teacher: 'Guru',
  student: 'Siswa',
  system: 'Sistem',
}
export const roleLabel = (code) => ROLES[code] ?? code

/** Nama pelaku; aksi sistem (job berkala) tidak punya pengguna. */
export const actorLabel = (log) =>
  log.actorName ?? (log.actorRole === 'system' ? 'Sistem' : 'Pengguna tidak dikenal')
