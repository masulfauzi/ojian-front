import { watch } from 'vue'
import { setApiErrorListener, setAuthHandlers } from '@/shared/api/http'
import { PRODUCT_INACTIVE } from '@/shared/api/errorCodes'
import { useAuthStore } from '@/modules/auth'
import { useProductStore } from '@/modules/billing'

/**
 * Sambungkan http client (shared) dengan auth store (modul auth).
 * `shared` tidak mengenal modul, jadi ketergantungannya dibalik lewat handler.
 */
export function wireAuth({ pinia, router }) {
  const auth = useAuthStore(pinia)

  setAuthHandlers({
    getAccessToken: () => auth.accessToken,
    refreshTokens: () => auth.refresh(),
    // Token impersonasi tidak pernah di-refresh; 401 → kembali ke sesi platform (lihat layout).
    canRefresh: () => !auth.isImpersonating,
    onTokenRejected: () => auth.handleTokenRejected(),
    onUnauthorized: () => {
      auth.clearSession()
      // Saat sesi sedang dipulihkan, guard yang akan mengarahkan ke login.
      if (!auth.initialized) return
      const current = router.currentRoute.value
      if (current.name === 'login') return
      router.replace({
        name: 'login',
        query: current.meta.requiresAuth ? { redirect: current.fullPath } : {},
      })
    },
  })
}

/**
 * Status produk SaaS mengikuti sesi: dimuat ulang setiap kali menu role aktif dimuat (login,
 * pemulihan sesi, ganti role, impersonasi) dan saat backend menolak tulis karena produk tidak
 * aktif (status lokal mungkin usang).
 */
export function wireProducts({ pinia }) {
  const auth = useAuthStore(pinia)
  const products = useProductStore(pinia)

  // `menus` selalu diganti array baru oleh loadAccess/clearSession (juga saat logout).
  watch(
    () => auth.menus,
    () => (auth.isAuthenticated ? products.load() : products.reset()),
  )

  setApiErrorListener((error) => {
    if (error?.code === PRODUCT_INACTIVE && auth.isAuthenticated) products.refresh()
  })
}
