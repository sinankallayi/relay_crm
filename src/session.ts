import type { Data } from './model'

const LEGACY_KEYS = ['relay.crm.v1', 'relay-auth', 'relay-auth-visit', 'relay-user', 'relay-visit']

export function emptyData(): Data {
  return { firms: [], branches: [], users: [], leads: [], events: [] }
}

export function clearLegacyMockStorage() {
  if (typeof window === 'undefined') return
  try {
    for (const key of LEGACY_KEYS) {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    }
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (k && k.startsWith('relay.firm.branches.')) localStorage.removeItem(k)
    }
  } catch {
    // Ignore storage access errors in restricted privacy modes.
  }
}
