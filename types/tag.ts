import { z } from 'zod'

export const CreateTagSchema = z.object({
  name: z.string().trim().min(1).max(50),
})

export type CreateTagInput = z.infer<typeof CreateTagSchema>
