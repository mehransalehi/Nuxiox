import { eq } from 'drizzle-orm'
import { userData } from '~~/server/database/schema.gen'

/**
 * Generate a 32-character hex string suitable as an API key.
 * Uses cryptographically secure random bytes.
 */
function generateKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Sanitize a string for use as a Cloudflare Worker name.
 * Lowercase, hyphens only, no special chars.
 */
function sanitizeName(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
}

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const id = Number(getRouterParam(event, 'id'))
  if (!id) {
    throw createError({ statusCode: 400, message: 'Invalid user ID' })
  }

  const body = await readBody(event)

  if (!body || !body.cloudflare_api_token) {
    throw createError({ statusCode: 400, message: 'cloudflare_api_token is required' })
  }

  // Derive account ID from the Cloudflare API token
  const cfResp = await fetch('https://api.cloudflare.com/client/v4/accounts', {
    headers: {
      'Authorization': `Bearer ${body.cloudflare_api_token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!cfResp.ok) {
    throw createError({ statusCode: 400, message: 'Cloudflare API token نامعتبر است یا دسترسی کافی ندارد' })
  }
  const cfData: any = await cfResp.json()
  const accounts = cfData?.result
  if (!accounts || accounts.length === 0) {
    throw createError({ statusCode: 400, message: 'برای این توکن هیچ حسابی یافت نشد' })
  }
  const cloudflareAccountId = accounts[0].id

  const db = useDb(event)

  // Verify user exists
  const [existing] = await db
    .select()
    .from(userData)
    .where(eq(userData.user_id, id))
    .limit(1)

  if (!existing) {
    throw createError({ statusCode: 404, message: 'User not found' })
  }

  // --- Generate secrets ---
  const adminApiKey = existing.bot_token || generateKey()
  const userApiKey = existing.user_api_key || generateKey()
  // On redeploy, preserve existing worker_name and DB name
  const workerName = body.worker_name || existing.deployment_id || sanitizeName(`user-${id}-asahoo-bot`)
  const d1DatabaseName = body.d1_database_name || (existing.deployment_id ? `${existing.deployment_id.replace(/-bot$/, '')}-db` : sanitizeName(`user-${id}-asahoo-db`))

  // --- Read environment config ---
  // Required env vars:
  //   DEPLOY_GITHUB_TOKEN   — GitHub PAT with repo scope for dispatching workflows
  //   DEPLOY_CALLBACK_SECRET — shared secret between Nuxiox and the workflow for callback auth
  //   GITHUB_REPO_OWNER      — GitHub org/username (e.g. "phoenix")
  //   GITHUB_REPO_NAME       — GitHub repo name (e.g. "asahoo")
  const githubOwner = process.env.GITHUB_REPO_OWNER
  const githubRepo = process.env.GITHUB_REPO_NAME
  const githubToken = process.env.DEPLOY_GITHUB_TOKEN
  const callbackSecret = process.env.DEPLOY_CALLBACK_SECRET

  if (!githubOwner || !githubRepo || !githubToken || !callbackSecret) {
    throw createError({ statusCode: 500, message: 'Deployment not configured — missing GITHUB_REPO_OWNER, GITHUB_REPO_NAME, DEPLOY_GITHUB_TOKEN, or DEPLOY_CALLBACK_SECRET environment variables' })
  }

  // --- Build callback URL from request host ---
  const host = getHeader(event, 'host') || 'localhost'
  const callbackUrl = `https://${host}/api/admin/deploy/callback`

  // --- Persist deployment metadata ---
  await (db.update(userData) as any)
    .set({
      bot_token: adminApiKey,
      user_api_key: userApiKey,
      deployment_status: 'pending',
      deployment_id: workerName,
      cf_token: body.cloudflare_api_token,
      updated_at: new Date(),
    })
    .where(eq(userData.user_id, id))

  // --- Dispatch GitHub Actions workflow ---
  const ghResponse = await fetch(
    `https://api.github.com/repos/${githubOwner}/${githubRepo}/actions/workflows/deploy-bot.yml/dispatches`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${githubToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'asahoo-dashboard',
      },
      body: JSON.stringify({
        ref: 'main',
        inputs: {
          worker_name: workerName,
          d1_database_name: d1DatabaseName,
          openrouter_key: body.openrouter_key || '',
          cloudflare_api_token: body.cloudflare_api_token,
          cloudflare_account_id: cloudflareAccountId,
          callback_url: callbackUrl,
          callback_secret: callbackSecret,
          admin_api_key: adminApiKey,
          user_api_key: userApiKey,
        },
      }),
    },
  )

  if (!ghResponse.ok) {
    const errorText = await ghResponse.text()

    // Roll back deployment status on failure
    await (db.update(userData) as any)
      .set({ deployment_status: 'failed', updated_at: new Date() })
      .where(eq(userData.user_id, id))

    throw createError({ statusCode: 502, message: `GitHub dispatch failed: ${errorText}` })
  }

  return {
    success: true,
    deployment_id: workerName,
    status: 'pending',
  }
})