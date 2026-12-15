import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { toMenu } from '@/modules/auth'
import { toNavItem } from '../menu'
import SidebarNav from '../layouts/SidebarNav.vue'

const Blank = { template: '<div />' }

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard', component: Blank },
      { path: '/journals', component: Blank },
      { path: '/my-attendance', component: Blank },
    ],
  })
}

const API_MENUS = [
  { id: 'm1', code: 'dashboard', name: 'Dashboard', type: 'page', path: '/dashboard' },
  {
    id: 'g1',
    code: 'teaching',
    name: 'Pembelajaran',
    type: 'group',
    product: 'learning',
    locked: true,
    children: [
      {
        id: 'm2',
        code: 'my_journals',
        name: 'Jurnal Mengajar',
        type: 'page',
        path: '/journals',
        product: 'learning',
        locked: true,
      },
      {
        id: 'm3',
        code: 'my_attendance',
        name: 'Presensi Saya',
        type: 'page',
        path: '/my-attendance',
        product: 'learning',
        locked: false,
      },
    ],
  },
]

async function mountNav(items) {
  const router = makeRouter()
  router.push('/dashboard')
  await router.isReady()
  return mount(SidebarNav, {
    props: { items },
    global: { plugins: [router], directives: { tooltip: {} } },
  })
}

describe('sidebar: gembok produk', () => {
  it('toMenu & toNavItem membawa product dan locked (default core / false)', () => {
    const items = API_MENUS.map(toMenu).map(toNavItem)
    expect(items[0]).toMatchObject({ to: '/dashboard', product: 'core', locked: false })
    expect(items[1].children[0]).toMatchObject({
      to: '/journals',
      product: 'learning',
      locked: true,
    })
    expect(items[1].children[1].locked).toBe(false)
  })

  it('menu terkunci tetap berupa tautan, dengan ikon gembok dan keterangan', async () => {
    const wrapper = await mountNav(API_MENUS.map(toMenu).map(toNavItem))

    const locks = wrapper.findAll('[data-testid="menu-lock"]')
    expect(locks).toHaveLength(1)
    expect(locks[0].attributes('title')).toBe('Produk belum aktif')

    const journal = wrapper.findAll('a').find((a) => a.text().includes('Jurnal Mengajar'))
    expect(journal.attributes('href')).toBe('/journals')
    expect(journal.classes()).toContain('is-locked')
    expect(journal.text()).toContain('Produk belum aktif')

    const attendance = wrapper.findAll('a').find((a) => a.text().includes('Presensi Saya'))
    expect(attendance.classes()).not.toContain('is-locked')
  })
})
