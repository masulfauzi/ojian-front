import axe from 'axe-core'

/**
 * Pelanggaran aksesibilitas serius/kritis pada elemen, satu baris per aturan (hanya untuk test).
 * jsdom tidak menghitung warna dan tata letak; kontras diperiksa di browser.
 */
export async function seriousViolations(element) {
  const { violations } = await axe.run(element, {
    resultTypes: ['violations'],
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  })
  return violations
    .filter((v) => ['serious', 'critical'].includes(v.impact))
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}
