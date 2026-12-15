// Produk SaaS (sama dengan backend internal/shared/product).
export const PRODUCT_CORE = 'core'
export const PRODUCT_ADMIN = 'admin'
export const PRODUCT_LEARNING = 'learning'
export const PRODUCT_EXAM = 'exam'

export const PRODUCTS = [PRODUCT_CORE, PRODUCT_ADMIN, PRODUCT_LEARNING, PRODUCT_EXAM]

export const PRODUCT_LABELS = {
  [PRODUCT_CORE]: 'Inti',
  [PRODUCT_ADMIN]: 'Administrasi',
  [PRODUCT_LEARNING]: 'Pembelajaran',
  [PRODUCT_EXAM]: 'Ujian',
}

// State status produk dari backend.
export const STATE_ACTIVE = 'active'
export const STATE_TRIAL = 'trial'
export const STATE_GRACE = 'grace'
export const STATE_EXPIRED = 'expired'
export const STATE_NONE = 'none'
export const STATE_PER_EVENT = 'per_event'
export const STATE_FREE = 'free'

/** Langganan dianggap hampir habis bila tersisa sebanyak ini (hari) atau kurang. */
export const EXPIRING_DAYS = 14

/** Halaman Langganan & Tagihan. */
export const BILLING_PATH = '/billing'

/** Kode menu Langganan & Tagihan (hak `view` diperlukan untuk GET /billing/products). */
export const BILLING_MENU_CODE = 'billing'

export const productLabel = (product) => PRODUCT_LABELS[product] ?? product
