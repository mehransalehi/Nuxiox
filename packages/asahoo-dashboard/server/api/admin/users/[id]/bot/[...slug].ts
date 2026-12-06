import { users, userData } from '~~/server/database/schema.gen'
import { eq } from 'drizzle-orm'
import { getCloudflareEnv } from '~~/server/utils/cloudflare'
import { getHeader, readRawBody } from 'h3'

/**
 * Call the bot worker, preferring the Cloudflare service binding when available.
 * Falls back to standard fetch for local dev and non-Cloudflare environments.
 */
async function callBot(path: string, options: { method: string; headers: Record<string, string>; body?: string }, event: any) {
  const cloudflareEnv = getCloudflareEnv(event)
  const botBinding = (cloudflareEnv as any).BOT as any

  if (botBinding) {
    // Service binding — works within the same Cloudflare account, avoids error 1042
    const url = new URL(path, 'https://internal')
    const request = new Request(url.toString(), options)
    return await botBinding.fetch(request)
  }

  // Fallback: direct HTTP fetch (local dev, custom servers, different accounts)
  return await fetch(path, options)
}

export default defineEventHandler(async (event) => {
  try {
    // 1. Admin auth
    await requireAdmin(event)

    // 2. Extract the target user id from route params
    const id = Number(getRouterParam(event, 'id'))
    if (!id) {
      throw createError({ statusCode: 400, statusMessage: 'شناسه کاربر نامعتبر است.' })
    }

    // 3. Look up the user's bot credentials
    const db = useDb(event)
    const [botConfig] = await db.select({
      bot_url: userData.bot_url,
      bot_token: userData.bot_token,
    }).from(userData).where(eq(userData.user_id, id)).limit(1)

    if (!botConfig || !botConfig.bot_url || !botConfig.bot_token) {
      throw createError({ statusCode: 503, statusMessage: 'ربات برای این کاربر پیکربندی نشده است.' })
    }

    const botUrl = botConfig.bot_url.replace(/\/+$/, '')
    const botToken = botConfig.bot_token

    // 4. Extract slug — for [...slug] this captures everything after /api/admin/users/[id]/bot/
    const slug = getRouterParam(event, 'slug') || ''

    // Map dashboard API paths to bot API paths
    const apiPath = slug === 'profile' ? 'business/profile' : slug === 'import' ? 'bot/import' : slug

    // Forward query params
    const query = getQuery(event) as Record<string, string>
    const queryString = Object.keys(query).length > 0
      ? '?' + new URLSearchParams(query).toString()
      : ''

    const targetUrl = `${botUrl}/api/${apiPath}${queryString}`

    const method = event.method
    const headers: Record<string, string> = {
      'X-Admin-Key': botToken,
    }

    // Forward request body for mutating methods
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      const reqContentType = getHeader(event, 'content-type') || 'application/json'
      const isTextPlain = reqContentType.includes('text/plain')

      if (isTextPlain) {
        // For text/plain, forward the raw body without JSON wrapping
        const rawBody = await readRawBody(event)
        const response = await callBot(targetUrl, {
          method,
          headers: {
            ...headers,
            'Content-Type': 'text/plain',
          },
          body: rawBody || undefined,
        }, event)

        if (!response.ok) {
          const errorText = await response.text()
          throw createError({
            statusCode: 502,
            statusMessage: errorText || 'خطا از سمت ربات',
          })
        }

        const resContentType = response.headers.get('content-type') || ''
        if (resContentType.includes('application/json')) {
          return await response.json()
        }
        return await response.text()
      }

      const body = await readBody(event)
      const response = await callBot(targetUrl, {
        method,
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      }, event)

      if (!response.ok) {
        const errorText = await response.text()
        throw createError({
          statusCode: 502,
          statusMessage: errorText || 'خطا از سمت ربات',
        })
      }

      const contentType = response.headers.get('content-type') || ''
      if (contentType.includes('application/json')) {
        return await response.json()
      }
      return await response.text()
    }

    // GET, DELETE, and other methods — no body
    const response = await callBot(targetUrl, { method, headers }, event)

    if (!response.ok) {
      const errorText = await response.text()
      throw createError({
        statusCode: 502,
        statusMessage: errorText || 'خطا از سمت ربات',
      })
    }

    const contentType = response.headers.get('content-type') || ''
    if (contentType.includes('application/json')) {
      return await response.json()
    }
    return await response.text()
  } catch (error: any) {
    // Pass through well-formed HTTP errors from createError
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'خطای داخلی سرور',
    })
  }
})