import { z } from 'zod'

export const categorySchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório').max(100, 'Nome muito longo (máx. 100 caracteres)'),
})

export type CategoryFormData = z.infer<typeof categorySchema>
