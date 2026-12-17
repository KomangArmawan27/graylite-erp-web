import { z } from 'zod'
import { FormRecordSchema } from './form'

export const FlowCurrentStateSchema = z
  .object({
    seq: z.number(),
    label: z.string(),
    color: z.string().nullable().optional(),
    canEdit: z.boolean().optional().default(true),
    stateAllowsEdit: z.boolean().optional().default(true),
  })
  .passthrough()

export const FlowStateSchema = z
  .object({
    seq: z.number(),
    label: z.string(),
    color: z.string().nullable().optional(),
    idx: z.number().optional(),
  })
  .passthrough()

export const FlowTransitionSchema = z
  .object({
    to: z.number(),
    label: z.string(),
    confirm: z.string().nullable().optional(),
    locksDocument: z.boolean().optional(),
  })
  .passthrough()

export const FlowHistoryItemSchema = z
  .object({
    flowId: z.number(),
    from: z.number(),
    to: z.number(),
    at: z.string(),
    user: z.string().nullable().optional(),
    ok: z.boolean().optional().default(true),
    message: z.string().nullable().optional(),
    docNo: z.string().nullable().optional(),
  })
  .passthrough()

export const FlowResponseSchema = z
  .object({
    doctypeId: z.number().optional(),
    docId: z.number().optional(),
    current: FlowCurrentStateSchema,
    states: z.array(FlowStateSchema).default([]),
    transitionsKnown: z.boolean().optional().default(false),
    transitions: z.array(FlowTransitionSchema).default([]),
    history: z.array(FlowHistoryItemSchema).default([]),
  })
  .passthrough()

export const FlowTransitionResponseSchema = z
  .object({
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
