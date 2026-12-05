import { eq } from 'drizzle-orm'
import { users, userData } from '~~/server/database/schema.gen'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const id = Number(getRouterParam(event, 'id'))
  const db = useDb(event)

  // Only allow deleting users with role='user'
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.id, id))
    .limit(1)

  if (!existing || existing.role !== 'user') {
    throw createError({ statusCode: 404, message: 'User not found' })
  }

  const body = await readBody(event)
  const cleanupCf = body?.cleanup_cloudflare === true

  if (cleanupCf) {
    // Look up the user's deploy credentials
    const [botConfig] = await db
      .select({
        cf_token: userData.cf_token,
        deployment_id: userData.deployment_id,
        bot_url: userData.bot_url,
      })
      .from(userData)
      .where(eq(userData.user_id, id))
      .limit(1)

    if (botConfig?.cf_token) {
      const cfToken = botConfig.cf_token
      const accountId = body.cloudflare_account_id

      if (accountId && botConfig.deployment_id) {
        // Delete the worker
        try {
          await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/scripts/${botConfig.deployment_id}`,
            {
              method: 'DELETE',
              headers: {
                'Authorization': `Bearer ${cfToken}`,
                'Content-Type': 'application/json',
              },
            },
          )
        } catch (e) {
          console.error('Failed to delete Cloudflare Worker:', e)
        }
      }
    }

    // Delete D1 database — needs database_id which we don't store.
    // The workflow creates a D1 DB with name derived from worker_name.
    // We can try to delete it by name via the API if we have the account_id.
    if (botConfig?.cf_token && body.cloudflare_account_id) {
      try {
        const dbsResp = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${body.cloudflare_account_id}/d1/database`,
          {
            headers: {
              'Authorization': `Bearer ${botConfig.cf_token}`,
              'Content-Type': 'application/json',
            },
          },
        )
        if (dbsResp.ok) {
          const dbs: any = await dbsResp.json()
          const dbName = body.d1_database_name || `${botConfig.deployment_id?.replace(/-bot$/, '')}-db`
          const dbToDelete = (dbs?.result || []).find((d: any) => d.name === dbName)
          if (dbToDelete?.uuid) {
            await fetch(
              `https://api.cloudflare.com/client/v4/accounts/${body.cloudflare_account_id}/d1/database/${dbToDelete.uuid}`,
              {
                method: 'DELETE',
                headers: {
                  'Authorization': `Bearer ${botConfig.cf_token}`,
                  'Content-Type': 'application/json',
                },
              },
            )
          }
        }
      } catch (e) {
        console.error('Failed to delete D1 database:', e)
      }
    }
  }

  await db.delete(users).where(eq(users.id, id))

  return { success: true }
})