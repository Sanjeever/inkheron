import { z } from 'zod'
export const scope = z.enum([
  'drafts:read',
  'drafts:write',
  'publish',
  'media:upload',
])
export const issue = z.strictObject({
  name: z.string().trim().min(1).max(64),
  scopes: scope
    .array()
    .min(1)
    .max(4)
    .refine(items => new Set(items).size === items.length),
  days: z.number().int().min(1).max(365),
})
export function permission(method: string, parts: string[]) {
  const [resource, id, action] = parts
  if (resource === 'media' && method === 'POST' && parts.length === 1)
    return 'media:upload'
  if (resource !== 'posts') return null
  if (parts.length === 1)
    return method === 'GET'
      ? 'drafts:read'
      : method === 'PUT'
        ? 'drafts:write'
        : null
  if (!z.uuid().safeParse(id).success) return null
  if (parts.length === 2 && method === 'GET') return 'drafts:read'
  if (
    parts.length === 3 &&
    method === 'POST' &&
    (action === 'publish' || action === 'withdraw')
  )
    return 'publish'
  return null
}
