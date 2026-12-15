<script setup>
import Tag from 'primevue/tag'
import { productLabel } from '@/modules/billing'
import { sourceLabel } from '../constants'

/** Produk aktif sekolah beserta sisa harinya. */
defineProps({
  products: { type: Array, required: true },
})

const text = (p) => {
  const trial = p.source === 'payment' ? '' : ` · ${sourceLabel(p.source).toLowerCase()}`
  const days = p.daysLeft === null ? '' : ` · ${p.daysLeft} hari`
  return `${productLabel(p.product)}${trial}${days}`
}
</script>

<template>
  <div class="tag-list">
    <Tag
      v-for="p in products"
      :key="p.product"
      :value="text(p)"
      :severity="p.source === 'trial' ? 'info' : 'success'"
    />
    <span v-if="!products.length" class="text-muted">Tidak ada</span>
  </div>
</template>
