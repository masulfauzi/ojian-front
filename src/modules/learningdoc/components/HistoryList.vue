<script setup>
import { formatDateTime } from '@/shared/utils/format'
import { ACTION_LABELS } from '../constants'

/** Riwayat pengumpulan, yang terbaru di atas. */
defineProps({ items: { type: Array, default: () => [] } })
</script>

<template>
  <section class="form-stack">
    <h3 class="form-section-title">Riwayat</h3>
    <ol class="doc-history" data-testid="doc-history">
      <li v-for="(item, index) in [...items].reverse()" :key="index">
        <strong>{{ ACTION_LABELS[item.action] ?? item.action }}</strong>
        <div v-if="item.note" class="doc-history__note">{{ item.note }}</div>
        <div class="text-muted">{{ item.actor }} · {{ formatDateTime(item.createdAt) }}</div>
      </li>
    </ol>
  </section>
</template>
