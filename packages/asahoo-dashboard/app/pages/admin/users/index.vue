<script setup lang="ts">
import { useToastStore } from '~~/packages/base/app/stores/toast'
definePageMeta({ middleware: ['authenticated'], layout: 'admin' })

useHead(() => ({ title: 'مدیریت کاربران' }))

const toastStore = useToastStore()
const { data: usersList, refresh } = await useFetch('/api/admin/users', {
  default: () => [] as any[],
})
const searchQuery = ref('')
const showForm = ref(false)
const editingUser = ref<any>(null)
const form = reactive({
  username: '',
  email: '',
  password: '',
  cloudflare_api_token: '',
  openrouter_key: '',
  cloudflare_account_id: '',
  instagram_account_id: '',
  instagram_user_id: '',
  instagram_page_id: '',
})
const isSubmitting = ref(false)
const isDeploying = ref(false)
const deployResult = ref<{bot_url?: string; worker_name?: string} | null>(null)
const connectingInstagram = ref<number | null>(null)

// Search
const searchResults = computed(() => {
  if (!searchQuery.value) return usersList.value
  const q = searchQuery.value.toLowerCase()
  return usersList.value.filter(
    (u: any) =>
      u.email?.toLowerCase().includes(q) ||
      u.username?.toLowerCase().includes(q)
  )
})

function resetForm() {
  form.username = ''
  form.email = ''
  form.password = ''
  form.cloudflare_api_token = ''
  form.openrouter_key = ''
  form.cloudflare_account_id = ''
  form.instagram_account_id = ''
  form.instagram_user_id = ''
  form.instagram_page_id = ''
  editingUser.value = null
  showForm.value = false
  deployResult.value = null
}

function openCreate() {
  resetForm()
  showForm.value = true
}

function openEdit(user: any) {
  editingUser.value = user
  form.username = user.username
  form.email = user.email
  form.password = ''
  form.cloudflare_api_token = ''
  form.openrouter_key = ''
  form.cloudflare_account_id = ''
  form.instagram_account_id = user.instagram_account_id || ''
  form.instagram_user_id = user.instagram_user_id || ''
  form.instagram_page_id = user.instagram_page_id || ''
  showForm.value = true
}

async function save() {
  if (isSubmitting.value) return
  isSubmitting.value = true
  try {
    if (editingUser.value) {
      const body: Record<string, any> = {
        username: form.username,
        email: form.email,
        instagram_account_id: form.instagram_account_id || undefined,
        instagram_user_id: form.instagram_user_id || undefined,
        instagram_page_id: form.instagram_page_id || undefined,
      }
      if (form.password) body.password = form.password
      await $fetch(`/api/admin/users/${editingUser.value.id}`, {
        method: 'PUT',
        body,
      })
      toastStore.push('کاربر با موفقیت به‌روزرسانی شد', 'success')
    } else {
      await $fetch('/api/admin/users', {
        method: 'POST',
        body: {
          username: form.username,
          email: form.email,
          password: form.password,
        },
      })
      toastStore.push('کاربر با موفقیت ایجاد شد', 'success')
    }
    resetForm()
    await refresh()
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    isSubmitting.value = false
  }
}

// Deployment status helpers
function deploymentBadge(status: string | null | undefined) {
  if (status === 'active') return 'badge-success'
  if (status === 'pending') return 'badge-warning'
  if (status === 'failed') return 'badge-error'
  return 'badge-ghost'
}
function deploymentLabel(status: string | null | undefined) {
  if (status === 'active') return 'فعال'
  if (status === 'pending') return 'در انتظار'
  if (status === 'failed') return 'خطا'
  return 'مستقرسازی نشده'
}

async function deployUser() {
  if (isDeploying.value || !form.cloudflare_api_token) return
  isDeploying.value = true
  deployResult.value = null

  let userId: number | null = editingUser.value?.id ?? null

  try {
    if (!userId) {
      const created: any = await $fetch('/api/admin/users', {
        method: 'POST',
        body: {
          username: form.username,
          email: form.email,
          password: form.password,
        },
      })
      userId = created.id || created.user?.id
      if (!userId) throw new Error('شناسه کاربر یافت نشد')
    }

    const res: any = await $fetch(`/api/admin/users/${userId}/deploy`, {
      method: 'POST',
      body: {
        cloudflare_api_token: form.cloudflare_api_token,
        cloudflare_account_id: form.cloudflare_account_id,
        openrouter_key: form.openrouter_key || undefined,
      },
    })

    deployResult.value = {
      bot_url: res.bot_url,
      worker_name: res.worker_name,
    }
    toastStore.push('ربات با موفقیت مستقرسازی شد', 'success')
    await refresh()
  } catch (error: any) {
    toastStore.showZodError(error)
    deployResult.value = null
  } finally {
    isDeploying.value = false
  }
}

async function remove(id: number) {
  if (!confirm('آیا از حذف این کاربر اطمینان دارید؟')) return
  try {
    await $fetch(`/api/admin/users/${id}`, { method: 'DELETE' })
    toastStore.push('کاربر با موفقیت حذف شد', 'success')
    await refresh()
  } catch (error: any) {
    toastStore.push(error.message || 'خطا در حذف کاربر', 'error')
  }
}

async function connectInstagram(userId: number) {
  connectingInstagram.value = userId
  try {
    const res: any = await $fetch(`/api/admin/instagram/auth-url?user_id=${userId}`)
    if (res.url) {
      window.open(res.url, '_blank', 'noopener,noreferrer')
      toastStore.push('لینک اتصال اینستاگرام در تب جدید باز شد', 'success')
    }
  } catch (error: any) {
    toastStore.push(error?.data?.message || error?.message || 'خطا در دریافت لینک اتصال', 'error')
  } finally {
    connectingInstagram.value = null
  }
}
</script>

<template>
  <AdminPage>
    <div class="space-y-4">
      <!-- Form Card -->
      <AdminCard v-if="showForm" :title="editingUser ? 'ویرایش کاربر' : 'کاربر جدید'">
        <AdminUiText label="نام کاربری" v-model="form.username" />
        <AdminUiText label="ایمیل" v-model="form.email" />
        <AdminUiText
          :label="editingUser ? 'رمز عبور (خالی بگذارید تا تغییر نکند)' : 'رمز عبور'"
          type="password"
          v-model="form.password"
        />

        <!-- Deploy section: only on create form -->
        <template v-if="!editingUser">
          <div class="divider text-sm opacity-60 mt-4">مستقرسازی ربات</div>
          <template v-if="!deployResult">
            <AdminUiText label="توکن API ابری" type="password" v-model="form.cloudflare_api_token" placeholder="توکن API ابری" />
            <AdminUiText label="کلید API OpenRouter" type="password" v-model="form.openrouter_key" placeholder="اختیاری — می‌توان بعداً تنظیم کرد" />
            <AdminUiText label="شناسه حساب ابری" v-model="form.cloudflare_account_id" placeholder="شناسه حساب ابری" />
            <div class="flex gap-2 mt-2">
              <button class="btn btn-primary" :disabled="isDeploying || !form.cloudflare_api_token" @click="deployUser">
                {{ isDeploying ? 'در حال مستقرسازی...' : 'مستقرسازی ربات' }}
              </button>
            </div>
          </template>
          <template v-else>
            <div class="flex items-center gap-3 mt-2 p-3 bg-green-50 rounded">
              <span class="badge badge-success">Deployed ✓</span>
              <span class="font-mono text-sm" dir="ltr">{{ deployResult.bot_url }}</span>
              <span v-if="deployResult.worker_name" class="text-xs opacity-60">({{ deployResult.worker_name }})</span>
            </div>
          </template>
        </template>

        <!-- On edit form: show existing bot info read-only -->
        <template v-if="editingUser && editingUser.bot_url">
          <div class="divider text-sm opacity-60 mt-4">اطلاعات ربات</div>
          <div class="flex items-center gap-3 mt-2 p-3 bg-base-200 rounded">
            <span class="font-mono text-sm" dir="ltr">{{ editingUser.bot_url }}</span>
            <span class="badge" :class="deploymentBadge(editingUser.deployment_status)">
              {{ deploymentLabel(editingUser.deployment_status) }}
            </span>
          </div>
        </template>

        <div class="divider text-sm opacity-60 mt-4">اینستاگرام</div>
        <AdminUiText label="شناسه حساب اینستاگرام" v-model="form.instagram_account_id" placeholder="BoxAPI account_id (UUID)" />
        <AdminUiText label="شناسه کاربر اینستاگرام" v-model="form.instagram_user_id" placeholder="Instagram user ID" />
        <AdminUiText label="شناسه پیج" v-model="form.instagram_page_id" placeholder="Facebook Page ID" />
        <div class="flex gap-2 mt-2">
          <button class="btn btn-primary" :disabled="isSubmitting" @click="save">
            {{ isSubmitting ? 'در حال ذخیره...' : 'ذخیره' }}
          </button>
          <button class="btn" @click="resetForm">انصراف</button>
        </div>
      </AdminCard>

      <!-- Users List Card -->
      <AdminCard title="کاربران">
        <!-- Search -->
        <div class="mb-4">
          <input
            v-model="searchQuery"
            type="text"
            placeholder="جستجوی کاربر..."
            class="input input-bordered w-full"
          />
        </div>

        <!-- New User Button -->
        <button v-if="!showForm" class="btn btn-primary mb-4" @click="openCreate">
          <i class="fa-solid fa-plus ml-1" />
          کاربر جدید
        </button>

        <!-- Table -->
        <div v-if="searchResults.length === 0" class="text-center py-8 opacity-60">
          <AdminThereIsNo />
        </div>
        <div v-else class="overflow-x-auto">
          <table class="table table-zebra w-full">
            <thead>
              <tr>
                <th>شناسه</th>
                <th>نام کاربری</th>
                <th>ایمیل</th>
                <th>وضعیت مستقرسازی</th>
                <th>اینستاگرام</th>
                <th>تاریخ ایجاد</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in searchResults" :key="user.id">
                <td>{{ user.id }}</td>
                <td>{{ user.username }}</td>
                <td>{{ user.email }}</td>
                <td>
                  <span class="badge badge-sm" :class="deploymentBadge(user.deployment_status)">
                    {{ deploymentLabel(user.deployment_status) }}
                  </span>
                </td>
                <td>
                  <span v-if="user.instagram_account_id" class="badge badge-success badge-sm">
                    {{ user.instagram_user_id || 'متصل' }}
                  </span>
                  <span v-else class="badge badge-ghost badge-sm">غیرفعال</span>
                </td>
                <td>{{ new Date(user.created_at).toLocaleDateString('fa-IR') }}</td>
                <td>
                  <div class="flex gap-2">
                    <NuxtLink :to="`/admin/users/${user.id}`" class="btn btn-xs btn-ghost">
                      <i class="fa-solid fa-eye" />
                      جزئیات
                    </NuxtLink>
                    <button class="btn btn-xs" @click="openEdit(user)">
                      <i class="fa-solid fa-pen" />
                      ویرایش
                    </button>
                    <button
                      class="btn btn-xs btn-info"
                      :disabled="connectingInstagram === user.id"
                      @click="connectInstagram(user.id)"
                    >
                      <i class="fa-brands fa-instagram" />
                      {{ connectingInstagram === user.id ? '...' : 'اتصال اینستاگرام' }}
                    </button>
                    <button class="btn btn-xs btn-error" @click="remove(user.id)">
                      <i class="fa-solid fa-trash" />
                      حذف
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AdminCard>
    </div>
  </AdminPage>
</template>