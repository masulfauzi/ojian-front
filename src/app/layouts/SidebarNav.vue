<script setup>
defineProps({
  /**
   * Item dari useMenu(): halaman { key, label, icon, to, product, locked } atau grup
   * { key, label, children }.
   */
  items: { type: Array, required: true },
})

const LOCKED_HINT = 'Produk belum aktif'
</script>

<template>
  <nav class="sidebar-nav" aria-label="Menu">
    <template v-for="item in items" :key="item.key">
      <div v-if="item.children" class="sidebar-nav__group">
        <div class="sidebar-nav__group-label">{{ item.label }}</div>
        <RouterLink
          v-for="child in item.children"
          :key="child.key"
          :to="child.to"
          class="sidebar-nav__link"
          :class="{ 'is-locked': child.locked }"
          active-class="is-active"
        >
          <i :class="child.icon" aria-hidden="true" />
          <span class="sidebar-nav__label">{{ child.label }}</span>
          <i
            v-if="child.locked"
            v-tooltip.right="LOCKED_HINT"
            class="pi pi-lock sidebar-nav__lock"
            :title="LOCKED_HINT"
            data-testid="menu-lock"
            aria-hidden="true"
          />
          <span v-if="child.locked" class="visually-hidden">({{ LOCKED_HINT }})</span>
        </RouterLink>
      </div>
      <RouterLink
        v-else
        :to="item.to"
        class="sidebar-nav__link"
        :class="{ 'is-locked': item.locked }"
        active-class="is-active"
      >
        <i :class="item.icon" aria-hidden="true" />
        <span class="sidebar-nav__label">{{ item.label }}</span>
        <i
          v-if="item.locked"
          v-tooltip.right="LOCKED_HINT"
          class="pi pi-lock sidebar-nav__lock"
          :title="LOCKED_HINT"
          data-testid="menu-lock"
          aria-hidden="true"
        />
        <span v-if="item.locked" class="visually-hidden">({{ LOCKED_HINT }})</span>
      </RouterLink>
    </template>
  </nav>
</template>
