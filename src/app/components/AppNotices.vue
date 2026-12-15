<script setup>
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Toast from 'primevue/toast'
import { useToast } from 'primevue/usetoast'
import { useAuthStore } from '@/modules/auth'
import { canAccessRoute } from '../router/guards'
import { onNotice } from '@/shared/utils/notices'

/**
 * Toast pemberitahuan global (lihat `shared/utils/notices.js`), mis. error PRODUCT_INACTIVE dari
 * interceptor http, dengan tombol aksi opsional yang membuka halaman lain.
 */
const GROUP = 'app-notices'
const LIFE = 8000

const toast = useToast()
const router = useRouter()
const auth = useAuthStore()

// Tautan aksi hanya untuk yang boleh membuka halamannya (mis. Langganan & Tagihan milik admin).
const allowedAction = (action) =>
  action && canAccessRoute(router.resolve(action.to), auth) ? action : null

let stop = null
onMounted(() => {
  stop = onNotice((notice) =>
    toast.add({
      group: GROUP,
      severity: notice.severity ?? 'info',
      summary: notice.summary,
      detail: notice.detail,
      life: notice.life ?? LIFE,
      action: allowedAction(notice.action),
    }),
  )
})
onBeforeUnmount(() => stop?.())

function runAction(message) {
  toast.remove(message)
  router.push(message.action.to)
}
</script>

<template>
  <Toast :group="GROUP" position="top-right">
    <template #message="{ message }">
      <div class="app-notice">
        <div class="app-notice__summary">{{ message.summary }}</div>
        <div class="app-notice__detail">{{ message.detail }}</div>
        <Button
          v-if="message.action"
          class="app-notice__action"
          :label="message.action.label"
          size="small"
          @click="runAction(message)"
        />
      </div>
    </template>
  </Toast>
</template>
