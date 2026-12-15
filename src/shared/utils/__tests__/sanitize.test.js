import { describe, expect, it } from 'vitest'
import { sanitizeRichText } from '../sanitize'

const dom = (html) => {
  const template = document.createElement('template')
  template.innerHTML = sanitizeRichText(html)
  return template.content
}

describe('sanitizeRichText: HTML soal', () => {
  it.each([
    ['SVG onload', '<svg onload="alert(1)"><circle r="1"/></svg>'],
    [
      'SMIL mengubah href',
      '<svg><a><animate attributeName="href" values="javascript:alert(1)"/><text>x</text></a></svg>',
    ],
    ['MathML xlink', '<math><mtext xlink:href="javascript:alert(1)">x</mtext></math>'],
    [
      'mXSS lewat namespace',
      '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">',
    ],
    ['form bersarang', '<form><div></form><form><input onfocus="alert(1)" autofocus></form>'],
    [
      'style dan object',
      '<style>*{display:none}</style><object data="javascript:alert(1)"></object>',
    ],
    ['skema URL disamarkan', '<a href="jav&#x09;ascript:alert(1)">x</a>'],
  ])('membuang %s', (_, html) => {
    const root = dom(`<p>aman</p>${html}`)
    expect(root.textContent).toContain('aman')
    expect(root.querySelector('script,style,svg,math,form,input,object,iframe,animate')).toBeNull()
    for (const el of root.querySelectorAll('*')) {
      for (const { name, value } of el.attributes) {
        expect(name).not.toMatch(/^on/i)
        if (name !== 'title') expect(value).not.toMatch(/script:/i)
      }
    }
  })

  it('mempertahankan format soal, gambar media, tabel, dan titik rumpang', () => {
    const root = dom(
      '<h2>Judul</h2><p><strong>a</strong> <em>b</em> x<sup>2</sup></p><ul><li>c</li></ul>' +
        '<table><tbody><tr><td colspan="2">d</td></tr></tbody></table>' +
        '<img src="https://cdn.example/a.png" alt="gambar" data-media-id="m1">' +
        '<span class="blank-slot" id="blank-v0-b1"></span>',
    )
    for (const selector of [
      'h2',
      'strong',
      'em',
      'sup',
      'ul > li',
      'td[colspan="2"]',
      'img[src="https://cdn.example/a.png"][alt="gambar"][data-media-id="m1"]',
      'span.blank-slot#blank-v0-b1',
    ]) {
      expect(root.querySelector(selector), selector).not.toBeNull()
    }
  })

  it('tautan tab baru diberi rel aman; atribut style dari pengguna dibuang', () => {
    const link = dom(
      '<a href="https://example.com" target="_blank" style="position:fixed">x</a>',
    ).querySelector('a')
    expect(link.getAttribute('href')).toBe('https://example.com')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow')
    expect(link.hasAttribute('style')).toBe(false)
  })
})
