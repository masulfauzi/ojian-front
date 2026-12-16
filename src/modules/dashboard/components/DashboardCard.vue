<script setup>
import { computed, useId } from 'vue'
import Button from 'primevue/button'
import Skeleton from 'primevue/skeleton'
import { useLoader } from '@/shared/composables/useLoader'
import { useProductGuard } from '@/modules/billing'

/**
 * Satu kartu dasbor: memuat datanya sendiri sehingga kegagalan satu kartu tidak mengganggu yang
 * lain. `load` mengembalikan null bila sekolah belum punya semester aktif.
 */
const props = defineProps({
  title: { type: String, required: true },
  icon: { type: String, required: true },
  load: { type: Function, required: true },
  /** Produk pemilik data; bila tidak aktif, datanya tetap tampil dengan keterangan. */
  product: { type: String, required: true },
  /** Halaman asal angka; fungsi bila tujuannya bergantung pada data. */
  to: { type: [Object, Function], required: true },
  linkLabel: { type: String, required: true },
})

const titleId = useId()
const { data, loading, error, load: reload } = useLoader(() => props.load())
reload()

const { reason } = useProductGuard(() => props.product)
const target = computed(() =>
  typeof props.to === 'function' ? props.to(data.value ?? {}) : props.to,
)
</script>

<template>
  <section class="dashboard-card" :aria-labelledby="titleId" :aria-busy="loading">
    <h2 :id="titleId" class="dashboard-card__title">
      <i :class="icon" aria-hidden="true" /> {{ title }}
    </h2>
    <p v-if="reason" class="dashboard-card__note">
      <i class="pi pi-lock" aria-hidden="true" /> {{ reason }}
    </p>
    <div class="dashboard-card__body">
      <div v-if="loading" role="status">
        <span class="visually-hidden">Memuat {{ title }}…</span>
        <Skeleton width="5rem" height="2rem" />
        <Skeleton class="dashboard-card__skeleton" height="1rem" />
      </div>
      <div v-else-if="error" role="alert" class="dashboard-card__error">
        <p>Data tidak dapat dimuat. {{ error.message }}</p>
        <Button
          label="Coba lagi"
          icon="pi pi-refresh"
          size="small"
          severity="secondary"
          outlined
          :aria-label="`Coba lagi memuat ${title}`"
          @click="reload()"
        />
      </div>
      <p v-else-if="!data" class="text-muted">Belum ada semester aktif.</p>
      <slot v-else :data="data" />
    </div>
    <RouterLink :to="target" class="link-strong dashboard-card__link">
      {{ linkLabel }} <i class="pi pi-arrow-right" aria-hidden="true" />
    </RouterLink>
  </section>
</template>
