import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AxiosError } from 'axios'
import { useAuthStore } from '@/modules/auth'
import { useProductStore } from '@/modules/billing'
import { http } from '@/shared/api/http'
import { wireAuth, wireProducts } from '../bootstrap'

function fail(config, status, data = {}) {
  const response = { data, status, statusText: String(status), headers: {}, config }
  throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', config, null, response)
}

describe('bootstrap: produk & impersonasi', () => {
  let pinia, auth, products

  beforeEach(() => {
    pinia = createPinia()
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div />' } }],
    })
    wireAuth({ pinia, router })
    wireProducts({ pinia })
    auth = useAuthStore(pinia)
    products = useProductStore(pinia)
    vi.spyOn(products, 'load').mockResolvedValue()
    vi.spyOn(products, 'refresh').mockResolvedValue()
    vi.spyOn(products, 'reset')
  })

  it('status produk dimuat ulang setiap menu dimuat; direset saat keluar', async () => {
    auth.accessToken = 'tok'
    auth.user = { id: 'u', name: 'A', school: { id: 's' } }
    auth.menus = [{ id: 'm', type: 'page', path: '/dashboard', children: [] }]
    await nextTick()
    expect(products.load).toHaveBeenCalledTimes(1)

    auth.clearSession()
    await nextTick()
    expect(products.reset).toHaveBeenCalled()
  })

  it('PRODUCT_INACTIVE dari backend memicu refresh status produk', async () => {
    auth.accessToken = 'tok'
    auth.user = { id: 'u', name: 'A', school: { id: 's' } }
    const original = http.defaults.adapter
    http.defaults.adapter = async (config) =>
      fail(config, 403, { code: 'PRODUCT_INACTIVE', message: 'Produk belum aktif' })
    await http.post('/journals', {}).catch(() => {})
    http.defaults.adapter = original
    expect(products.refresh).toHaveBeenCalledTimes(1)
  })

  it('401 pada token impersonasi diteruskan ke handleTokenRejected (bukan refresh)', async () => {
    auth.accessToken = 'imp'
    auth.user = { id: 'u', name: 'A', school: { id: 's' } }
    auth.impersonation = { sessionId: 's1', expiresAt: null }
    const handle = vi.spyOn(auth, 'handleTokenRejected').mockResolvedValue(true)
    const refresh = vi.spyOn(auth, 'refresh')
    const original = http.defaults.adapter
    http.defaults.adapter = async (config) => fail(config, 401, { message: 'Sesi dihentikan' })
    await http.get('/students').catch(() => {})
    http.defaults.adapter = original
    expect(handle).toHaveBeenCalledTimes(1)
    expect(refresh).not.toHaveBeenCalled()
  })
})
