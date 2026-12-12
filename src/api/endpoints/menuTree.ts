import { apiClient } from '../client'
import { MenuTreeResponseSchema, type MenuTreeResponse } from '../schemas/menuTree'

export async function getMenuTree(): Promise<MenuTreeResponse> {
  const res = await apiClient.get('/menu/tree')
  return MenuTreeResponseSchema.parse(res.data)
}
