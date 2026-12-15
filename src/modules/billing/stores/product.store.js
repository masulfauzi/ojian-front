import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from '@/modules/auth'
import * as billingApi from '../api/billing.api'
import {
  BILLING_MENU_CODE,
  EXPIRING_DAYS,
  PRODUCT_CORE,
  PRODUCTS,
  STATE_ACTIVE,
  STATE_GRACE,
  STATE_TRIAL,
} from '../constants'
import { productUntil } from '../utils/subscription'

const DAY_MS = 24 * 60 * 60 * 1000

/** Sisa hari (dibulatkan ke atas, minimal 0) sampai `date`; null bila tanpa tanggal. */
export function daysUntil(date, now = Date.now()) {
  if (!date) return null
  const ms = new Date(date).getTime() - now
  if (Number.isNaN(ms)) return null
  return Math.max(0, Math.ceil(ms / DAY_MS))
}

const baseStatus = (product, active, state = null) => ({
  product,
  active,
  state,
  validUntil: null,
  graceUntil: null,
  current: null,
  pending: null,
  examTrialAvailable: false,
  examTrialMaxParticipants: 0,
  plan: null,
})

/** Semua produk aktif (pengguna platform: produk tidak berlaku). */
const allActive = () => Object.fromEntries(PRODUCTS.map((p) => [p, baseStatus(p, true)]))

/**
 * Status produk diturunkan dari menu sidebar (`locked`) untuk pengguna tanpa hak lihat
 * Langganan & Tagihan (mis. guru): produk dengan menu terkunci dianggap tidak aktif.
 */
export function statusesFromMenus(menus = []) {
  const result = allActive()
  const visit = (items) => {
    for (const menu of items) {
      if (menu.locked && menu.product && menu.product !== PRODUCT_CORE) {
        result[menu.product] = baseStatus(menu.product, false)
      }
      visit(menu.children ?? [])
    }
  }
  visit(menus)
  return result
}

/**
 * Status produk SaaS sekolah (core/admin/learning/exam) dari `GET /billing/products`.
 *
 * - Pengguna platform (tanpa sekolah): semua produk dianggap aktif.
 * - Pengguna sekolah dengan hak lihat menu `billing`: dari API (masa berlaku, trial, tenggang).
 * - Pengguna sekolah lain (guru, siswa) atau bila API gagal: diturunkan dari gembok menu.
 *
 * Dimuat otomatis setiap kali menu role aktif dimuat (login, pemulihan sesi, ganti role,
 * impersonasi) — lihat `app/bootstrap.js`. Panggil `refresh()` setelah pembayaran.
 */
export const useProductStore = defineStore('product', () => {
  const statuses = ref({})
  // api | menus | platform | null (belum dimuat)
  const source = ref(null)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref(null)

  let requestSeq = 0

  function reset() {
    requestSeq += 1
    statuses.value = {}
    source.value = null
    loading.value = false
    loaded.value = false
    error.value = null
  }

  function settle(next, from, err = null) {
    statuses.value = next
    source.value = from
    error.value = err
    loaded.value = true
    loading.value = false
  }

  /** Muat ulang status produk sesuai pengguna & role aktif. Tidak pernah melempar error. */
  async function load() {
    const auth = useAuthStore()
    const seq = ++requestSeq
    if (!auth.isAuthenticated) {
      reset()
      return
    }
    if (auth.isPlatformUser) {
      settle(allActive(), 'platform')
      return
    }
    if (!auth.can(BILLING_MENU_CODE)) {
      settle(statusesFromMenus(auth.menus), 'menus')
      return
    }
    loading.value = true
    try {
      const list = await billingApi.fetchProducts()
      if (seq !== requestSeq) return
      settle({ ...allActive(), ...Object.fromEntries(list.map((s) => [s.product, s])) }, 'api')
    } catch (err) {
      if (seq !== requestSeq) return
      settle(statusesFromMenus(auth.menus), 'menus', err)
    }
  }

  const refresh = () => load()

  /** Status satu produk. Produk tidak dikenal/belum dimuat dianggap aktif (backend tetap menegakkan). */
  function status(product) {
    if (!product || product === PRODUCT_CORE) return baseStatus(PRODUCT_CORE, true, 'free')
    return statuses.value[product] ?? baseStatus(product, true)
  }

  const isActive = (product) => status(product).active

  /**
   * Pemberitahuan langganan untuk banner dashboard:
   *   { product, kind: 'trial' | 'expiring' | 'grace', daysLeft, until, hasPending }
   */
  const notices = computed(() => {
    if (source.value !== 'api') return []
    const now = Date.now()
    const list = []
    for (const s of Object.values(statuses.value)) {
      if (!s?.active) continue
      const hasPending = Boolean(s.pending)
      if (s.state === STATE_TRIAL && s.validUntil) {
        list.push({
          product: s.product,
          kind: 'trial',
          daysLeft: daysUntil(s.validUntil, now),
          until: productUntil(s),
          hasPending,
        })
      } else if (s.state === STATE_GRACE && s.graceUntil) {
        list.push({
          product: s.product,
          kind: 'grace',
          daysLeft: daysUntil(s.graceUntil, now),
          until: s.graceUntil,
          hasPending,
        })
      } else if (s.state === STATE_ACTIVE && s.validUntil) {
        const daysLeft = daysUntil(s.validUntil, now)
        if (daysLeft <= EXPIRING_DAYS) {
          list.push({
            product: s.product,
            kind: 'expiring',
            daysLeft,
            until: productUntil(s),
            hasPending,
          })
        }
      }
    }
    return list.sort((a, b) => PRODUCTS.indexOf(a.product) - PRODUCTS.indexOf(b.product))
  })

  /** Info trial event ujian gratis (null bila tidak tersedia). */
  const examTrial = computed(() => {
    const exam = statuses.value.exam
    return exam?.examTrialAvailable ? { maxParticipants: exam.examTrialMaxParticipants } : null
  })

  return {
    statuses,
    source,
    loading,
    loaded,
    error,
    notices,
    examTrial,
    load,
    refresh,
    reset,
    status,
    isActive,
  }
})
