import { FILE_TYPES, MAX_FILE_MB, MAX_FILES } from '../constants'

const extension = (name) => /\.([^.]+)$/.exec(name ?? '')?.[1].toLowerCase() ?? ''

/** Pemeriksaan awal; isi berkas tetap diperiksa server. null = boleh diunggah. */
export function fileProblem(file) {
  if (!Object.hasOwn(FILE_TYPES, extension(file.name)))
    return 'Jenis berkas tidak didukung. Gunakan PDF, DOCX, XLSX, PPTX, JPG, PNG, atau WebP.'
  if (!file.size) return 'Berkas kosong.'
  if (file.size > MAX_FILE_MB * 1024 * 1024) return `Ukuran berkas maksimal ${MAX_FILE_MB} MB.`
  return null
}

/**
 * Pisahkan berkas pilihan menjadi yang boleh diunggah dan yang ditolak beserta alasannya.
 * `existing`: jumlah berkas yang sudah terunggah.
 */
export function checkFiles(files, existing = 0) {
  const accepted = []
  const rejected = []
  for (const file of files) {
    const message =
      fileProblem(file) ??
      (existing + accepted.length >= MAX_FILES
        ? `Maksimal ${MAX_FILES} berkas per perangkat.`
        : null)
    if (message) rejected.push({ name: file.name, message })
    else accepted.push(file)
  }
  return { accepted, rejected }
}

/** image | pdf | null (Office: hanya bisa diunduh). */
export function previewKind(mimeType) {
  if (mimeType === 'application/pdf') return 'pdf'
  return /^image\/(jpeg|png|webp)$/.test(mimeType ?? '') ? 'image' : null
}

/** URL bertanda tangan memaksa unduhan, jadi halaman tidak berpindah. */
export function startDownload(url) {
  const link = document.createElement('a')
  link.href = url
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}
