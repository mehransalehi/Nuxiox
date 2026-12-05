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
})
function sanitizeName(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
}

const isSubmitting = ref(false)
const isDeploying = ref(false)
const deployResult = ref<{bot_url?: string; worker_name?: string} | null>(null)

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
  showForm.value = true
}

async function deployUser() {
  if (isDeploying.value || isSubmitting.value) return
  if (!form.username || !form.email || !form.password || !form.cloudflare_api_token) {
    toastStore.push('نام کاربری، ایمیل، رمز عبور و توکن API ابری الزامی است', 'error')
    return
  }
  if (form.password.length < 8) {
    toastStore.push('رمز عبور باید حداقل ۸ کاراکتر باشد', 'error')
    return
  }
  isDeploying.value = true
  deployResult.value = null

  let userId: number | null = null
  try {
    // 1. Create user first
    isSubmitting.value = true
    const created: any = await $fetch('/api/admin/users', {
      method: 'POST',
      body: {
        username: form.username,
        email: form.email,
        password: form.password,
      },
    })
    userId = created.id
    if (!userId) throw new Error('شناسه کاربر یافت نشد')

    // 2. Dispatch deploy
    const workerName = sanitizeName(`${form.username}-asahoo-bot`)
    const d1DbName = sanitizeName(`${form.username}-asahoo-db`)
    const res: any = await $fetch(`/api/admin/users/${userId}/deploy`, {
      method: 'POST',
      body: {
        cloudflare_api_token: form.cloudflare_api_token,
        openrouter_key: form.openrouter_key || undefined,
        worker_name: workerName,
        d1_database_name: d1DbName,
      },
    })

    deployResult.value = {
      worker_name: res.deployment_id || workerName,
    }
    toastStore.push('کاربر ایجاد شد و ربات در حال مستقرسازی...', 'success')
    resetForm()
    await refresh()
  } catch (error: any) {
    // If user was created but deploy failed, clean up
    if (userId) {
      try { await $fetch(`/api/admin/users/${userId}`, { method: 'DELETE' }) } catch {}
      toastStore.push('مستقرسازی ربات ناموفق بود — کاربر حذف شد', 'error')
    } else {
      toastStore.showZodError(error)
    }
    deployResult.value = null
  } finally {
    isDeploying.value = false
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

// Edit user — only used when editingUser is set
async function save() {
  if (isSubmitting.value || !editingUser.value) return
  isSubmitting.value = true
  try {
    const body: Record<string, any> = {
      username: form.username,
      email: form.email,
    }
    if (form.password) body.password = form.password
    await $fetch(`/api/admin/users/${editingUser.value.id}`, {
      method: 'PUT',
      body,
    })
    toastStore.push('کاربر با موفقیت به‌روزرسانی شد', 'success')
    resetForm()
    await refresh()
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    isSubmitting.value = false
  }
}

const connectingInstagram = ref<number | null>(null)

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

async function remove(id: number) {
  const user = searchResults.value.find((u: any) => u.id === id)
  const name = user?.username || `#${id}`
  if (!confirm(`آیا از حذف کاربر ${name} اطمینان دارید؟`)) return

  // Ask about Cloudflare cleanup if the user has a deployment
  let cleanupCf = false
  let cfAccountId = ''
  if (user?.deployment_id) {
    // Deployment exists — ask about cleanup
    cleanupCf = confirm('آیا می‌خواهید ربات و دیتابیس ابری مربوط به این کاربر نیز حذف شود؟')
    if (cleanupCf) {
      cfAccountId = prompt('شناسه حساب ابری را وارد کنید:') || ''
    }
  }

  try {
    const body: Record<string, any> = {}
    if (cleanupCf && cfAccountId) {
      body.cleanup_cloudflare = true
      body.cloudflare_account_id = cfAccountId
    }
    await $fetch(`/api/admin/users/${id}`, { method: 'DELETE', body })
    toastStore.push('کاربر با موفقیت حذف شد', 'success')
    await refresh()
  } catch (error: any) {
    toastStore.push(error.message || 'خطا در حذف کاربر', 'error')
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

        <!-- Edit mode: save/cancel buttons -->
        <template v-if="editingUser">
          <div class="flex gap-2 mt-2">
            <button class="btn btn-primary" :disabled="isSubmitting" @click="save">
              {{ isSubmitting ? 'در حال ذخیره...' : 'ذخیره' }}
            </button>
            <button class="btn" @click="resetForm">انصراف</button>
          </div>
        </template>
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