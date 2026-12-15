import { computed } from 'vue'
import { useAuthStore, useCan } from '@/modules/auth'
import { useProductGuard } from '@/modules/billing'
import { PRODUCT } from '../constants'

/**
 * Hak tulis halaman Administrasi. Tombol tampil menurut hak menu (`can`) dan dinonaktifkan bila
 * produk Administrasi tidak aktif (`canWrite`).
 *
 * `schoolOnly`: backend hanya menerima perubahan dari pengguna sekolah (penugasan dan tugas
 * tambahan); pengguna platform hanya melihat.
 */
export function useAdminAccess(menuCode, { schoolOnly = false } = {}) {
  const auth = useAuthStore()
  const permissions = useCan(menuCode)
  const { canWrite } = useProductGuard(PRODUCT)

  const can = computed(() =>
    schoolOnly && auth.isPlatformUser
      ? { ...permissions.value, create: false, update: false, delete: false }
      : permissions.value,
  )
  return { can, canWrite }
}
