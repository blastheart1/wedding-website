import { z } from 'zod'

export const MAX_NAMES = 40

const side = z.enum(['bride', 'groom', 'both'])
const name = z.string().trim().min(1, 'A name cannot be empty.').max(120, 'Names can be up to 120 characters.')

export const groupInputSchema = z.object({
  title: z.string().trim().min(1, 'Please give the group a title.').max(80, 'Titles can be up to 80 characters.'),
  side,
  attire: z.string().trim().max(120, 'The attire note can be up to 120 characters.').nullish().transform(value => value || null),
  visible: z.boolean().default(true),
  names: z.array(name).max(MAX_NAMES, `A group can have up to ${MAX_NAMES} names.`),
})
export type GroupInput = z.infer<typeof groupInputSchema>

const id = z.number().int().positive()

export const groupUpdateSchema = z.object({
  id,
  title: groupInputSchema.shape.title.optional(),
  side: side.optional(),
  attire: groupInputSchema.shape.attire.optional(),
  visible: z.boolean().optional(),
  names: groupInputSchema.shape.names.optional(),
})

export const reorderSchema = z.object({ order: z.array(id).max(100) })

export const seedFileSchema = z.object({ groups: z.array(groupInputSchema).max(60) })

/** Names typed one per line: trims each, drops blank lines. */
export function parseNames(text: string): string[] {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
}
