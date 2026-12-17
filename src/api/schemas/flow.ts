import { z } from 'zod'
import { FormRecordSchema } from './form'

const IdSchema = z.union([z.number(), z.string()])

export const FlowCurrentStateSchema = z
  .object({
    seq: z.number(),
    label: z.string(),
    color: z.string().nullable().optional(),
    canEdit: z.boolean().nullish().transform((v) => v !== false),
    stateAllowsEdit: z.boolean().nullish().transform((v) => v !== false),
  })
  .passthrough()

export const FlowStateSchema = z
  .object({
    seq: z.number(),
    label: z.string(),
    color: z.string().nullable().optional(),
    idx: z.number().nullable().optional(),
  })
  .passthrough()

export const FlowTransitionSchema = z
  .object({
    to: z.number(),
    label: z.string(),
    color: z.string().nullable().optional(),
    confirm: z.string().nullable().optional(),
    locksDocument: z.boolean().nullable().optional(),
  })
  .passthrough()

export const FlowHistoryItemSchema = z
  .object({
    flowId: IdSchema,
    from: z.number().nullable().optional(),
    to: z.number().nullable().optional(),
    at: z.string().nullable().optional(),
    user: z.string().nullable().optional(),
    ok: z.boolean().nullish().transform((v) => v !== false),
    message: z.string().nullable().optional(),
    docNo: z.string().nullable().optional(),
  })
  .passthrough()

export const FlowResponseSchema = z
  .object({
    doctypeId: IdSchema.nullable().optional(),
    docId: IdSchema.nullable().optional(),
    current: FlowCurrentStateSchema,
    states: z.array(FlowStateSchema).nullish().transform((v) => v ?? []),
    transitionsKnown: z.boolean().nullish().transform((v) => v === true),
    transitions: z.array(FlowTransitionSchema).nullish().transform((v) => v ?? []),
    history: z.array(FlowHistoryItemSchema).nullish().transform((v) => v ?? []),
  })
  .passthrough()

export const FlowTransitionResponseSchema = z
  .object({
    flowId: IdSchema.optional(),
    from: z.number().optional(),
    to: z.number().optional(),
    docNo: z.string().nullable().optional(),
    status: z.string().optional(),
    message: z.string().nullable().optional(),
    record: FormRecordSchema.optional(),
    flow: FlowResponseSchema.optional(),
  })
  .passthrough()

export type FlowCurrentState = z.infer<typeof FlowCurrentStateSchema>
export type FlowState = z.infer<typeof FlowStateSchema>
export type FlowTransition = z.infer<typeof FlowTransitionSchema>
export type FlowHistoryItem = z.infer<typeof FlowHistoryItemSchema>
export type FlowResponse = z.infer<typeof FlowResponseSchema>
export type FlowTransitionResponse = z.infer<typeof FlowTransitionResponseSchema>
