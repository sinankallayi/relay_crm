import type { Data } from './model'

const LEGACY_KEYS = ['relay.crm.v1', 'relay-auth', 'relay-auth-visit', 'relay-user', 'relay-visit']

export function emptyData(): Data {
  return { firms: [], users: [], leads: [], events: [] }
}

export function clearLegacyMockStorage() {
  if (typeof window === 'undefined') return
  for (const key of LEGACY_KEYS) {
    try {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    } catch {
      // Ignore storage access errors in restricted privacy modes.
    }
  }
}
