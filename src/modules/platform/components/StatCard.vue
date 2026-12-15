<script setup>
/** Angka ringkas; bila `to` diisi, kartu menjadi tautan ke daftar terkait. */
defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], required: true },
  hint: { type: String, default: '' },
  /** info | success | danger */
  tone: { type: String, default: '' },
  to: { type: Object, default: null },
})
</script>

<template>
  <component
    :is="to ? 'RouterLink' : 'div'"
    :to="to ?? undefined"
    class="stat-card"
    :class="[tone && `stat-card--${tone}`, { 'stat-card--link': to }]"
  >
    <span class="stat-card__label">{{ label }}</span>
    <span class="stat-card__value">{{ value }}</span>
    <small v-if="hint" class="text-muted">{{ hint }}</small>
  </component>
</template>
