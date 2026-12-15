<script setup>
import { formatNumber } from '@/shared/utils/format'
import { formatRupiah } from '../utils/bill'

// Rincian tagihan pengajuan event (lihat `submitBill`).
defineProps({
  bill: { type: Object, required: true },
})
</script>

<template>
  <dl class="detail-list" data-testid="event-bill">
    <dt>Siswa aktif kelas sasaran</dt>
    <dd data-testid="bill-participants">{{ formatNumber(bill.participants) }} peserta</dd>
    <dt>Harga per peserta</dt>
    <dd data-testid="bill-price">{{ formatRupiah(bill.price) }}</dd>
    <template v-if="bill.isTrial">
      <dt>Subtotal</dt>
      <dd>
        <s>{{ formatRupiah(bill.subtotal) }}</s>
      </dd>
      <dt>Jatah trial</dt>
      <dd data-testid="bill-trial">Gratis (maks. {{ formatNumber(bill.trialLimit) }} peserta)</dd>
    </template>
    <dt><strong>Total tagihan</strong></dt>
    <dd data-testid="bill-total">
      <strong>{{ formatRupiah(bill.total) }}</strong>
    </dd>
  </dl>
</template>
