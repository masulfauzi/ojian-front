<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { DEFAULT_PAGE_SIZE, usePagedList } from '@/shared/composables/usePagedList'
import { usePageVisible } from '@/shared/composables/usePageVisible'
import { useQueryState } from '@/shared/composables/useQueryState'
import { SchoolContextBar, useAcademicCalendar, useSchoolContext } from '@/modules/academic'
import { useCan } from '@/modules/auth'
import { fetchProducts, listActiveEntitlements, listInvoices } from '../api/billing.api'
import InvoiceList from '../components/InvoiceList.vue'
import ProductCard from '../components/ProductCard.vue'
import SubscribeDialog from '../components/SubscribeDialog.vue'
import {
  BILLING_MENU_CODE,
  INVOICE_KINDS,
  INVOICE_STATUSES,
  PRODUCT_ADMIN,
  PRODUCT_EXAM,
  PRODUCT_LEARNING,
} from '../constants'
import { useProductStore } from '../stores/product.store'
import { semesterEntitlement } from '../utils/subscription'

const CARDS = [PRODUCT_ADMIN, PRODUCT_LEARNING, PRODUCT_EXAM]

const router = useRouter()
const notify = useNotify()
const can = useCan(BILLING_MENU_CODE)
const canEvents = useCan('exam_events')
const store = useProductStore()

const { query, update, isActiveRoute } = useQueryState({
  school_id: { type: 'string' },
  page: { type: 'page' },
  status: { type: 'string', options: INVOICE_STATUSES.map((s) => s.value) },
  kind: { type: 'string', options: INVOICE_KINDS.map((k) => k.value) },
})
const school = useSchoolContext({ query, update })
const calendar = useAcademicCalendar(school.scopeId, school.ready)
const linkQuery = computed(() => (school.scopeId.value ? { school_id: school.scopeId.value } : {}))
// Backend: langganan hanya diajukan pengguna sekolah; platform memakai pemberian manual.
const canSubscribe = computed(() => can.value.create && !school.isPlatform.value)

// ---- Status produk ----
// Pengguna sekolah memakai store bersama (gembok dan banner ikut segar). Untuk pengguna platform
// store selalu "semua aktif", jadi status sekolah yang dipilih dibaca langsung.
const platformProducts = ref(null)
const platformError = ref(null)
let platformSeq = 0

async function loadPlatformProducts() {
  const seq = ++platformSeq
  platformError.value = null
  try {
    const list = await fetchProducts({ schoolId: school.scopeId.value })
    if (seq === platformSeq)
      platformProducts.value = Object.fromEntries(list.map((s) => [s.product, s]))
  } catch (error) {
    if (seq === platformSeq) platformError.value = error
  }
}

// Langganan aktif per semester (menentukan apakah semester ini masih bisa diajukan). Bila gagal
// dimuat, backend tetap menolak pengajuan ganda dengan 409.
const entitlements = ref([])
let entitlementSeq = 0

async function loadEntitlements() {
  const seq = ++entitlementSeq
  const items = await listActiveEntitlements({ schoolId: school.scopeId.value }).catch(() => [])
  if (seq === entitlementSeq) entitlements.value = items
}

async function refreshProducts() {
  if (school.ready.value) loadEntitlements()
  if (!school.isPlatform.value) await store.refresh()
  else if (school.ready.value) await loadPlatformProducts()
}

const productError = computed(() => (school.isPlatform.value ? platformError.value : store.error))
const cards = computed(() => {
  const source = school.isPlatform.value
    ? platformProducts.value
    : store.source === 'api' && store.statuses
  return source ? CARDS.map((product) => source[product]).filter(Boolean) : null
})

// ---- Invoice ----
const list = usePagedList((params) => listInvoices(params))

async function loadInvoices() {
  try {
    await list.fetch({
      schoolId: school.scopeId.value,
      page: query.value.page,
      limit: DEFAULT_PAGE_SIZE,
      status: query.value.status || undefined,
      kind: query.value.kind || undefined,
    })
  } catch (error) {
    notify.error(error)
  }
}

watch(query, () => isActiveRoute() && school.ready.value && loadInvoices(), { immediate: true })
watch(school.scopeId, () => {
  platformProducts.value = null
  entitlements.value = []
  if (school.isPlatform.value) refreshProducts()
})

// ---- Segarkan saat kembali ke halaman (pembayaran dikonfirmasi di luar aplikasi ini) ----
function refreshAll() {
  if (!school.ready.value) return
  refreshProducts()
  loadInvoices()
}

onMounted(() => {
  // Saat aplikasi baru dimuat, store sudah sedang memuat dari bootstrap.
  if (!store.loading) refreshProducts()
  else loadEntitlements()
})
usePageVisible(refreshAll)

// ---- Berlangganan ----
const subscribeVisible = ref(false)
const selected = ref(null)

function openSubscribe(status) {
  selected.value = status
  subscribeVisible.value = true
}

function onSubscribed({ invoice }) {
  notify.success(`Invoice ${invoice.number} diterbitkan. Selesaikan pembayaran agar produk aktif.`)
  store.refresh()
  router.push({ name: 'invoice-detail', params: { id: invoice.id } })
}

// 409: sudah diajukan dari tempat lain; tampilkan status terbaru di balik dialog.
const onSubscribeFailed = (error) => error.status === 409 && refreshAll()
</script>

<template>
  <div class="page">
    <PageHeader
      title="Langganan & Tagihan"
      description="Status produk sekolah, langganan semester, dan invoice"
    />

    <SchoolContextBar :context="school" />

    <template v-if="school.ready.value">
      <Message v-if="productError" severity="error" :closable="false" data-testid="product-error">
        <div class="app-banner__body">
          <span>Status produk tidak dapat dimuat. {{ productError.message }}</span>
          <Button label="Coba lagi" size="small" outlined @click="refreshProducts" />
        </div>
      </Message>
      <div v-else-if="!cards" class="center-block">
        <ProgressSpinner style="width: 3rem" />
      </div>
      <div v-if="cards && !productError" class="product-cards">
        <ProductCard
          v-for="status in cards"
          :key="status.product"
          :status="status"
          :semester="calendar.activeSemester.value"
          :subscription="
            semesterEntitlement(entitlements, status.product, calendar.activeSemester.value)
          "
          :can-subscribe="canSubscribe && !calendar.loading.value"
          :can-open-events="canEvents.view"
          :link-query="linkQuery"
          @subscribe="openSubscribe(status)"
        />
      </div>

      <Card>
        <template #title>Invoice</template>
        <template #content>
          <InvoiceList
            :invoices="list.items.value"
            :total="list.meta.value.total"
            :loading="list.loading.value"
            :query="query"
            :link-query="linkQuery"
            @update="update"
          />
        </template>
      </Card>
    </template>

    <SubscribeDialog
      v-if="selected && calendar.activeSemester.value"
      v-model:visible="subscribeVisible"
      :status="selected"
      :semester="calendar.activeSemester.value"
      @subscribed="onSubscribed"
      @failed="onSubscribeFailed"
    />
  </div>
</template>
