// Public API modul administration: hak tulis produk Administrasi dan pemetaan API yang sama untuk
// modul Administrasi lain (perangkat pembelajaran).
export { useAdminAccess } from './composables/useAdminAccess'
export { download, exportName, scoped, toSubjectRef, toTeacherRef } from './api/shared'
