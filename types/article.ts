import { z } from 'zod'

const MAX_CONTENT_LENGTH = 100_000

export const CreateArticleSchema = z.object({
  title: z.string().trim().min(1).max(255),
  content: z.string().min(1).max(MAX_CONTENT_LENGTH),
  tagIds: z.array(z.string()).optional(),
})

export const UpdateArticleSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    content: z.string().min(1).max(MAX_CONTENT_LENGTH).optional(),
    tagIds: z.array(z.string()).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one field must be provided',
  })

export const ArticleListQuerySchema = z.object({
  q: z.string().trim().optional(),
  tag: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
})

export const RevisionListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
})

export const BulkImportSchema = z.object({
  articles: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(255),
        content: z.string().min(1),
        tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
      }),
    )
    .min(1)
    .max(50),
})

export type CreateArticleInput = z.infer<typeof CreateArticleSchema>
export type UpdateArticleInput = z.infer<typeof UpdateArticleSchema>
export type ArticleListQuery = z.infer<typeof ArticleListQuerySchema>
export type RevisionListQuery = z.infer<typeof RevisionListQuerySchema>
export type BulkImportInput = z.infer<typeof BulkImportSchema>
