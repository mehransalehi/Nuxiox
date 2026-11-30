import { eq } from 'drizzle-orm'
import { userData } from '~~/server/database/schema.gen'

export default defineEventHandler(async (event) => {
  // --- Authenticate: callback secret must match ---
  // Set DEPLOY_CALLBACK_SECRET env var for shared secret auth between
  // Nuxiox and the GitHub Actions workflow (machine-to-machine).
  const callbackSecret = process.env.DEPLOY_CALLBACK_SECRET
  const headerSecret = getHeader(event, 'x-callback-secret')

  if (!callbackSecret || !headerSecret || callbackSecret !== headerSecret) {
    throw createError({ statusCode: 403, message: 'Invalid or missing callback secret' })
  }

  const body = await readBody(event)
  const db = useDb(event)

  if (!body || !body.worker_name || !body.status) {
    throw createError({ statusCode: 400, message: 'worker_name and status are required' })
  }

  // Find user_data by the deployment_id (= worker_name stored during deploy)
  const [record] = await db
    .select()
    .from(userData)
    .where(eq(userData.deployment_id, body.worker_name))
    .limit(1)

  if (!record) {
    throw createError({ statusCode: 404, message: `Deployment not found for worker: ${body.worker_name}` })
  }

  if (body.status === 'active') {
    await (db.update(userData) as any)
      .set({
        bot_url: body.bot_url || null,
        deployment_status: 'active',
        updated_at: new Date(),
      })
      .where(eq(userData.deployment_id, body.worker_name))
  } else {
    // failed or any other non-active status
    await (db.update(userData) as any)
      .set({
        deployment_status: 'failed',
        updated_at: new Date(),
      })
      .where(eq(userData.deployment_id, body.worker_name))
  }

  return { ok: true }
})