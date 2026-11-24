import { z } from 'zod';

const uuid = z.uuid();
const name = z.string().trim().min(1).max(100);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use o formato HH:MM.');

export const sectorCreateSchema = z.object({
  name,
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
});
export const sectorUpdateSchema = z.object({ name, isActive: z.boolean() });

export const shiftSchema = z.object({ name: z.string().trim().min(1).max(50), startTime: time, endTime: time })
  .refine((value) => value.startTime !== value.endTime, { message: 'Início e fim do turno devem ser diferentes.' });
export const shiftUpdateSchema = shiftSchema.extend({ isActive: z.boolean() });

export const teamSchema = z.object({ sectorId: uuid, shiftId: uuid, name });
export const teamUpdateSchema = z.object({ name, isActive: z.boolean() });

const optionSchema = z.object({ value: z.number().int().min(0).max(10), label: z.string().trim().max(80).nullable().optional() });
const questionFields = {
  text: z.string().trim().min(1).max(300),
  description: z.string().trim().max(300).nullable().optional(),
  isRequired: z.boolean(),
  position: z.number().int().min(0).default(1),
  options: z.array(optionSchema).min(2).max(11),
};

function validateOptions(value, ctx) {
  if (!value.options) return;
  const values = value.options.map((option) => option.value);
  const expected = value.isNps ? Array.from({ length: 11 }, (_, index) => index) : [1, 2, 3, 4, 5];
  if (value.isNps && !value.isRequired) {
    ctx.addIssue({ code: 'custom', path: ['isRequired'], message: 'A pergunta NPS deve ser obrigatória.' });
  }
  if (new Set(values).size !== values.length || expected.some((item) => !values.includes(item)) || values.length !== expected.length) {
    ctx.addIssue({ code: 'custom', path: ['options'], message: value.isNps ? 'O NPS precisa conter as notas de 0 a 10.' : 'A escala precisa conter as notas de 1 a 5.' });
  }
}

export const questionCreateSchema = z.object({
  ...questionFields,
  isNps: z.boolean().default(false),
  sectorId: uuid.optional(),
}).superRefine((value, ctx) => {
  if (value.isNps && value.sectorId) ctx.addIssue({ code: 'custom', path: ['sectorId'], message: 'A pergunta NPS é global e não pertence a um setor.' });
  if (!value.isNps && !value.sectorId) ctx.addIssue({ code: 'custom', path: ['sectorId'], message: 'Selecione o setor da pergunta.' });
  validateOptions(value, ctx);
});

export const questionUpdateSchema = z.object({
  text: questionFields.text,
  description: questionFields.description,
  isRequired: questionFields.isRequired,
  position: questionFields.position,
  isNps: z.boolean(),
  isActive: z.boolean(),
}).superRefine(validateOptions);
