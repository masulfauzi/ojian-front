// Public API modul auth. Modul lain hanya boleh mengimpor dari sini: `@/modules/auth`.
export { useAuthStore } from './stores/auth.store'
export { useCan } from './composables/useCan'
// Pemetaan AuthResponse (token + user + role) untuk endpoint lain yang juga memulai sesi.
export { toSession, toMenu } from './api/auth.api'
export {
  ROLE_SUPER_ADMIN,
  ROLE_SCHOOL_ADMIN,
  ROLE_TEACHER,
  ROLE_STUDENT,
  ROLE_PRINCIPAL,
  ROLE_VICE_PRINCIPAL_CURRICULUM,
  SYSTEM_ROLE_CODES,
  systemRoleLabel,
} from '@/shared/constants/roles'
export { default as ImpersonationBanner } from './components/ImpersonationBanner.vue'
