<script setup lang="ts">
interface NavItem {
  to: string
  label: string
  icon?: string
}

interface SubmenuGroup {
  title: string
  icon?: string
  items: NavItem[]
}

defineProps<{
  collapsed: boolean
  userEmail?: string | null
}>()

const emit = defineEmits<{
  logout: []
}>()

const openSubmenus = ref<Record<string, boolean>>({})

function toggleSubmenu(key: string) {
  openSubmenus.value[key] = !openSubmenus.value[key]
}

const userSections = [
  { to: '/user', label: 'داشبورد', icon: 'fa-solid fa-gauge' },
  { to: '/user/profile', label: 'پروفایل', icon: 'fa-solid fa-building' },
  { to: '/user/knowledge', label: 'دانش', icon: 'fa-solid fa-database' },
  { to: '/user/knowledge/types', label: 'دسته‌بندی دانش', icon: 'fa-solid fa-tags' },
  { to: '/user/knowledge/import', label: 'ورود اطلاعات', icon: 'fa-solid fa-upload' },
  { to: '/user/usage', label: 'آمار مصرف', icon: 'fa-solid fa-chart-line' },
  { to: '/user/conversations', label: 'مکالمات', icon: 'fa-solid fa-comment' },
  { to: '/user/reservations', label: 'نوبت‌ها', icon: 'fa-solid fa-calendar' },
  { to: '/user/settings', label: 'تنظیمات ربات', icon: 'fa-solid fa-sliders' },
]

const submenus: SubmenuGroup[] = [
  {
    title: 'مدیریت محتوا',
    icon: 'fa-solid fa-file-lines',
    items: [
      { to: '/admin/settings', label: 'تنظیمات سایت', icon: 'fa-solid fa-gear' },
      { to: '/admin/home-builder', label: 'خانه', icon: 'fa-solid fa-layer-group' },
      { to: '/admin/pages', label: 'صفحات', icon: 'fa-solid fa-file-lines' },
    ],
  },
  {
    title: 'وبلاگ',
    icon: 'fa-solid fa-blog',
    items: [
      { to: '/admin/blog', label: 'داشبورد', icon: 'fa-solid fa-blog' },
      { to: '/admin/blog/posts', label: 'نوشته‌ها', icon: 'fa-solid fa-newspaper' },
      { to: '/admin/blog/categories', label: 'دسته‌بندی', icon: 'fa-solid fa-tags' },
      { to: '/admin/blog/comments', label: 'نظرات', icon: 'fa-solid fa-comments' },
    ],
  },
  {
    title: 'خدمات و تیم',
    icon: 'fa-solid fa-briefcase',
    items: [
      { to: '/admin/services', label: 'خدمات', icon: 'fa-solid fa-briefcase' },
      { to: '/admin/colleagues', label: 'همکاران', icon: 'fa-solid fa-user-group' },
      { to: '/admin/testimonials', label: 'نظرات مشتریان', icon: 'fa-solid fa-quote-left' },
    ],
  },
  {
    title: 'مدیریت کاربران',
    icon: 'fa-solid fa-users',
    items: [
      { to: '/admin/users', label: 'کاربران', icon: 'fa-solid fa-users' },
      { to: '/admin/knowledge/import', label: 'ورود اطلاعات', icon: 'fa-solid fa-upload' },
      { to: '/admin/contact-messages', label: 'پیام‌های تماس', icon: 'fa-solid fa-envelope' },
    ],
  },
  {
    title: 'مدیا و ظاهر',
    icon: 'fa-solid fa-images',
    items: [
      { to: '/admin/media', label: 'مدیا', icon: 'fa-solid fa-images' },
      { to: '/admin/custom-images', label: 'تصاویر سفارشی', icon: 'fa-solid fa-wand-magic-sparkles' },
      { to: '/admin/custom-links', label: 'لینک‌های سفارشی', icon: 'fa-solid fa-link' },
    ],
  },
  {
    title: 'تنظیمات عمومی',
    icon: 'fa-solid fa-wrench',
    items: [
      { to: '/admin/i18n', label: 'زبان‌ها و ترجمه', icon: 'fa-solid fa-language' },
    ],
  },
]
</script>

<template>
  <aside class="h-full border-base-300 bg-base-100 text-base-content ltr:border-r rtl:border-l">
    <div class="flex h-full flex-col gap-4 p-3">
      <!-- Header -->
      <div class="flex items-center gap-3 px-2 pt-2">
        <div class="avatar placeholder">
          <div class="h-10 w-10 rounded-xl bg-primary text-primary-content flex justify-center items-center">
            <i class="fa-solid fa-user-shield" aria-hidden="true" />
          </div>
        </div>
        <div v-if="!collapsed" class="overflow-hidden">
          <p class="font-bold leading-5">{{ $t('admin.sidebar.adminPanel') }}</p>
          <p class="text-xs opacity-60">آساهو پنل</p>
        </div>
      </div>

      <div class="space-y-3 overflow-y-auto flex-1">
        <!-- User dashboard section -->
        <div class="space-y-2">
          <p v-if="!collapsed" class="px-3 text-xs font-semibold uppercase tracking-wide opacity-50">
            پنل کاربری
          </p>
          <ul class="menu menu-sm space-y-1 w-full">
            <AdminSidebarNavItem
              v-for="item in userSections"
              :key="item.to"
              :to="$localePath(item.to)"
              :label="item.label"
              :icon="item.icon"
              :collapsed="collapsed"
            />
          </ul>
        </div>

        <!-- Divider -->
        <div v-if="!collapsed" class="border-t border-base-300 mx-3" />

        <!-- Admin dashboard link -->
        <div class="space-y-2">
          <p v-if="!collapsed" class="px-3 text-xs font-semibold uppercase tracking-wide opacity-50">
            مدیریت مرکزی
          </p>
          <ul class="menu menu-sm space-y-1 w-full">
            <AdminSidebarNavItem
              to="/admin"
              :label="$t('admin.sidebar.dashboard')"
              icon="fa-solid fa-gauge"
              :collapsed="collapsed"
            />
          </ul>
        </div>

        <!-- Collapsible submenu groups -->
        <div class="space-y-1">
          <template v-for="group in submenus" :key="group.title">
            <!-- Collapsed mode: show first item as icon-only button -->
            <div v-if="collapsed" class="dropdown dropdown-right">
              <button tabindex="0" class="btn btn-ghost btn-sm w-full flex justify-center px-0" :title="group.title">
                <i :class="group.icon" class="w-4 text-center" aria-hidden="true" />
              </button>
              <ul tabindex="0" class="dropdown-content menu menu-sm bg-base-200 rounded-box z-50 w-52 p-2 shadow">
                <li v-for="item in group.items" :key="item.to">
                  <NuxtLink :to="$localePath(item.to)">
                    <i :class="item.icon" class="w-4 text-center" aria-hidden="true" />
                    {{ item.label }}
                  </NuxtLink>
                </li>
              </ul>
            </div>

            <!-- Expanded mode: collapsible group -->
            <div v-else class="collapse collapse-arrow rounded-lg" :class="{ 'collapse-open': openSubmenus[group.title] }">
              <input type="checkbox" :checked="!!openSubmenus[group.title]" @change="toggleSubmenu(group.title)" />
              <div class="collapse-title flex items-center gap-3 px-3 py-2 text-sm font-medium min-h-0">
                <i :class="group.icon" class="w-4 text-center" aria-hidden="true" />
                <span>{{ group.title }}</span>
              </div>
              <div class="collapse-content !pb-0 !pt-1">
                <ul class="menu menu-sm space-y-1 w-full">
                  <AdminSidebarNavItem
                    v-for="item in group.items"
                    :key="item.to"
                    :to="$localePath(item.to)"
                    :label="item.label"
                    :icon="item.icon"
                  />
                </ul>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- Footer: logout -->
      <div class="border-t border-base-300 pt-3">
        <p v-if="!collapsed" class="mb-2 truncate px-3 text-xs opacity-60">{{ userEmail }}</p>
        <button
          class="btn btn-ghost w-full justify-start text-error hover:bg-error/10"
          type="button"
          @click="emit('logout')"
        >
          <i class="fa-solid fa-right-from-bracket w-4 text-center" aria-hidden="true" />
          <span v-if="!collapsed">{{ $t('admin.sidebar.logout') }}</span>
        </button>
      </div>
    </div>
  </aside>
</template>