let accessToken: string | null = null

export const tokenStore = {
  getAccessToken(): string | null {
    return accessToken
  },
  setAccessToken(token: string | null) {
    accessToken = token
  },
  getRefreshToken(): string | null {
    return localStorage.getItem('graylite_refresh_token')
  },
  setRefreshToken(token: string | null) {
    if (token) {
      localStorage.setItem('graylite_refresh_token', token)
    } else {
      localStorage.removeItem('graylite_refresh_token')
    }
  },
  clear() {
    accessToken = null
    localStorage.removeItem('graylite_refresh_token')
  },
}
