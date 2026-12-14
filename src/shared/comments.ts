import { z } from 'zod'
export const commentBody = z.string().trim().min(1).max(2000)
export const guest = z.strictObject({
  name: z.string().trim().min(1).max(64),
  body: commentBody,
  parent_id: z.uuid().nullable(),
  challenge: z.string().max(2048).optional(),
})
export const moderation = z.enum(['pending', 'approved', 'spam'])
export type CommentRow = {
  id: string
  name: string
  body: string
  author: number
  created_at: number
  parent_name?: string | null
  parent_id: string | null
}
export type ModerationRow = CommentRow & {
  state: z.infer<typeof moderation>
  read_at: number | null
  title: string
  translation_id: string
}
export const command = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('configure'),
    enabled: z.boolean(),
    translation_id: z.uuid().optional(),
  }),
  z.object({
    action: z.literal('mark'),
    read: z.boolean(),
    ids: z.array(z.uuid()).min(1).max(20),
  }),
  z.object({ action: z.literal('review'), state: moderation, id: z.uuid() }),
  z.object({ action: z.literal('delete'), id: z.uuid() }),
  z.object({ action: z.literal('reply'), id: z.uuid(), body: commentBody }),
])
