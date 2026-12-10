import { apiClient } from '../client'
import { MenuResponseSchema, type MenuResponse } from '../schemas/menu'

export async function getMenu(): Promise<MenuResponse> {
  const res = await apiClient.get('/menu')
  return MenuResponseSchema.parse(res.data)
}
