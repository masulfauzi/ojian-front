// Nilai contoh dari migrasi backend 000053. Hanya untuk mengenali instruksi yang belum diisi;
// rekening sebenarnya selalu berasal dari database.
const SEEDED = {
  bankName: 'BANK CONTOH',
  accountNumber: '0000000000',
  accountHolder: 'NAMA PEMILIK REKENING',
  confirmationContact: '08xx-xxxx-xxxx',
  notes: 'Placeholder — ubah di Konsol Platform',
}

export const FIELD_LABELS = {
  bankName: 'Nama bank',
  accountNumber: 'Nomor rekening',
  accountHolder: 'Atas nama',
  confirmationContact: 'Kontak konfirmasi',
  notes: 'Catatan',
}

const clean = (value) => (value ?? '').trim().toLowerCase()

export function isPlaceholder(field, value) {
  if (!(field in SEEDED)) return false
  // Nomor rekening yang seluruhnya nol, dengan pemisah apa pun, juga contoh.
  if (field === 'accountNumber' && /^[0 .-]+$/.test(clean(value))) return true
  return clean(value) === clean(SEEDED[field])
}

/** Nama isian (label) yang masih berisi nilai contoh. */
export const placeholderFields = (settings) =>
  Object.keys(SEEDED)
    .filter((field) => isPlaceholder(field, settings?.[field]))
    .map((field) => FIELD_LABELS[field])
