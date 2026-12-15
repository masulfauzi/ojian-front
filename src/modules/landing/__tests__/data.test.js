import { describe, expect, it } from 'vitest'
import { FAQ } from '../data/faq'
import { NAV_LINKS } from '../data/navigation'
import { PILLARS } from '../data/pillars'
import { PRODUCTS, TRIAL_POINTS } from '../data/products'
import { QUESTION_TYPES } from '../data/questionTypes'
import { ROLES } from '../data/roles'
import { TRUST_POINTS } from '../data/trust'
import { WORKFLOWS } from '../data/workflows'

// Semua rute aplikasi dari routes.js modul (penjaga klaim fitur `available`).
const moduleRoutes = Object.values(
  import.meta.glob('@/modules/*/routes.js', { eager: true, import: 'default' }),
).flat()
const routePaths = new Set(moduleRoutes.map((r) => r.path))

const features = PILLARS.flatMap((p) => p.features)
const STATUSES = ['available', 'coming_soon']

/** Semua string di struktur data (untuk memeriksa HTML). */
const strings = (value) =>
  typeof value === 'string'
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(strings)
      : value && typeof value === 'object'
        ? Object.values(value).flatMap(strings)
        : []

const CONTENT = {
  PILLARS,
  PRODUCTS,
  TRIAL_POINTS,
  QUESTION_TYPES,
  WORKFLOWS,
  ROLES,
  TRUST_POINTS,
  FAQ,
  NAV_LINKS,
}

describe('data landing', () => {
  it('id unik di seluruh berkas data', () => {
    const ids = [
      ...PILLARS.map((p) => p.id),
      ...features.map((f) => f.id),
      ...QUESTION_TYPES.map((q) => q.id),
      ...WORKFLOWS.flatMap((w) => [w.id, ...w.steps.map((s) => s.id)]),
      ...ROLES.map((r) => r.id),
      ...TRUST_POINTS.map((t) => t.id),
      ...FAQ.map((f) => f.id),
      ...PRODUCTS.map((p) => p.id),
    ]
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i)
    expect(dupes).toEqual([])
  })

  it('struktur lengkap: enam pilar, fitur & jenis soal berstatus valid, 14 jenis soal', () => {
    expect(PILLARS).toHaveLength(6)
    for (const pillar of PILLARS) {
      expect(pillar.title && pillar.tagline && pillar.icon, pillar.id).toBeTruthy()
      expect(pillar.features.length, pillar.id).toBeGreaterThan(0)
    }
    for (const item of [...features, ...QUESTION_TYPES]) {
      expect(STATUSES, item.id).toContain(item.status)
      expect(item.title.trim(), item.id).not.toBe('')
      expect(item.summary.trim(), item.id).not.toBe('')
    }
    expect(QUESTION_TYPES).toHaveLength(14)
    expect(WORKFLOWS).toHaveLength(4)
    expect(ROLES.map((r) => r.title)).toEqual([
      'Siswa',
      'Guru',
      'Kepala Sekolah',
      'Wakasek Kurikulum',
      'Admin Presensi',
      'Admin Sekolah',
      'Super Admin',
    ])
    expect(FAQ.length).toBeGreaterThanOrEqual(10)
  })

  it('teks tanpa HTML', () => {
    const all = strings(CONTENT)
    const withHtml = all.filter((text) => /<[a-z/!]/i.test(text))
    expect(withHtml).toEqual([])
  })

  it('penjaga klaim: setiap fitur "available" dengan routePath punya rute di aplikasi', () => {
    const missing = features
      .filter((f) => f.status === 'available' && f.routePath && !routePaths.has(f.routePath))
      .map((f) => `${f.id} → ${f.routePath}`)
    expect(
      missing,
      `Fitur ditandai tersedia tetapi rutenya tidak ada: ${missing.join(', ')}`,
    ).toEqual([])
  })

  it('penjaga klaim: halaman tiap produk ada dan tidak terdaftar pada produk lain', () => {
    const products = new Map(moduleRoutes.map((r) => [r.path, r.meta?.product ?? 'exam']))
    for (const item of PRODUCTS) {
      for (const path of item.routePaths) expect(products.get(path), path).toBe(item.product)
    }
  })

  it('trial mengikuti ketentuan backend: 30 hari dan satu event gratis maksimal 50 peserta', () => {
    expect(TRIAL_POINTS[0]).toContain('30 hari')
    expect(TRIAL_POINTS[1]).toContain('maksimal 50 peserta')
  })

  it('harga tidak ditampilkan', () => {
    const priced = strings(CONTENT).filter((text) => /\bRp\s?\d|\bharga\b|\brupiah\b/i.test(text))
    expect(priced).toEqual([])
  })

  it('FAQ jenis soal menyebut jenis yang segera hadir', () => {
    const soon = QUESTION_TYPES.filter((q) => q.status === 'coming_soon')
    const answer = FAQ.find((f) => f.id === 'faq-jenis-soal').answer.toLowerCase()
    expect(answer).toContain('segera hadir')
    for (const q of soon) expect(answer).toContain(q.title.toLowerCase())
  })
})
