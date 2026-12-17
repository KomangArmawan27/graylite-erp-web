import { z } from 'zod'

export const AdminLintItemSchema = z
  .object({
    level: z.string(),
    message: z.string(),
  })
  .passthrough()

export const AdminLintResponseSchema = z
  .object({
    reports: z.array(AdminLintItemSchema).default([]),
  })
  .passthrough()

export const AdminCacheStatSchema = z
  .object({
    hits: z.number(),
    misses: z.number(),
  })
  .passthrough()

export const AdminRouteMetricSchema = z
  .object({
    count: z.number(),
    p50Ms: z.number(),
    p95Ms: z.number(),
    dbP95Ms: z.number().optional().default(0),
  })
  .passthrough()

export const AdminMetricsResponseSchema = z
  .object({
    windowSize: z.number().optional().default(0),
    slowQueries: z.number().optional().default(0),
    statusCounts: z.record(z.string(), z.number()).optional().default({}),
    cache: z.record(z.string(), AdminCacheStatSchema).optional().default({}),
    routes: z.record(z.string(), AdminRouteMetricSchema).optional().default({}),
    pools: z.record(z.string(), z.string()).optional().default({}),
  })
  .passthrough()

export const AdminCacheRefreshResponseSchema = z
  .object({
    ok: z.boolean(),
    message: z.string().optional(),
    cachesCleared: z.number().optional().default(0),
  })
  .passthrough()

export const HealthDbResponseSchema = z
  .object({
    status: z.string(),
    database: z.string().optional(),
  })
  .passthrough()

export type AdminLintItem = z.infer<typeof AdminLintItemSchema>
export type AdminLintResponse = z.infer<typeof AdminLintResponseSchema>
export type AdminMetricsResponse = z.infer<typeof AdminMetricsResponseSchema>
export type AdminCacheRefreshResponse = z.infer<typeof AdminCacheRefreshResponseSchema>
export type HealthDbResponse = z.infer<typeof HealthDbResponseSchema>
