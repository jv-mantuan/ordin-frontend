import { z } from 'zod'
import { MAX_AMOUNT } from './service.schema'
import { isFullDate, UNFINISHED_DATE_MESSAGE } from '../lib/period'

export const transactionSchema = z.object({
  name: z.string().min(1, 'Descrição é obrigatória').max(200, 'Descrição muito longa (máx. 200 caracteres)'),
  amount: z.number({ error: 'Valor inválido' }).positive('Valor deve ser positivo').max(MAX_AMOUNT, 'Valor acima do máximo permitido'),
  type: z.union([z.literal(0), z.literal(1)]),
  date: z.string().min(1, 'Data é obrigatória').refine((day) => day === '' || isFullDate(day), UNFINISHED_DATE_MESSAGE),
  /** "HH:MM", or '' when the time does not matter. */
  time: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, 'Hora inválida'),
  categoryId: z.string().min(1, 'Categoria é obrigatória'),
})

export type TransactionFormData = z.infer<typeof transactionSchema>
