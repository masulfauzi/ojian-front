// Saluran pemberitahuan global di luar komponen (mis. interceptor http). Komponen
// `AppNotices` di root aplikasi berlangganan dan menampilkannya sebagai toast.
//
// Bentuk notice: { code?, severity, summary, detail, action?: { label, to }, life? }

const listeners = new Set()
// Notice yang dikirim sebelum ada pendengar (mis. sebelum aplikasi di-mount) ditahan.
let pending = []

export function pushNotice(notice) {
  if (!listeners.size) {
    pending.push(notice)
    return
  }
  for (const listener of listeners) listener(notice)
}

/** Daftarkan pendengar; mengembalikan fungsi untuk berhenti. Notice tertahan langsung dikirim. */
export function onNotice(listener) {
  listeners.add(listener)
  const queued = pending
  pending = []
  for (const notice of queued) listener(notice)
  return () => listeners.delete(listener)
}

/** Untuk test. */
export function resetNotices() {
  listeners.clear()
  pending = []
}
