// Public API modul administration: hak tulis produk Administrasi dan pemetaan API yang sama untuk
// modul Administrasi lain (perangkat pembelajaran).
export { useAdminAccess } from './composables/useAdminAccess'
export { download, exportName, scoped, toSubjectRef, toTeacherRef } from './api/shared'
// Ringkasan mapel-kelas untuk dasbor pimpinan (sama dengan tampilan Validasi).
export { getValidation } from './api/assignment.api'
export { MENU_ASSIGNMENTS, PAIR_UNASSIGNED, PAIR_UNDER } from './constants'
