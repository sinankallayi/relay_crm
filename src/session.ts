import { storageKey, type Data } from './model'
import { seed } from './seed'

export function readData(): Data {
  const raw = localStorage.getItem(storageKey)
  if (raw) {
    const db = JSON.parse(raw)
    if (!['firms', 'users', 'leads', 'events'].every((key) => Array.isArray(db[key])))
      throw Error('Invalid local workspace data.')
    return db
  }
  const db = seed()
  localStorage.setItem(storageKey, JSON.stringify(db))
  return db
}

let current = '',
  release: (() => void) | undefined
export function signOut() {
  release?.()
  current = ''
  release = undefined
}
export async function acquire(id: string): Promise<boolean> {
  if (id === current) return true
  const key = 'relay-session-' + id
  // A Web Lock is shared by browser tabs and installed windows on this origin.
  if (navigator.locks) {
    return new Promise<boolean>((resolve, reject) => {
      void navigator.locks
        .request(key, { ifAvailable: true }, async (lock) => {
          if (!lock) {
            resolve(false)
            return
          }
          signOut()
          current = id
          await new Promise<void>((unlock) => {
            release = unlock
            resolve(true)
          })
        })
        .catch(reject)
    })
  }
  if (Number(localStorage.getItem(key)) > Date.now()) return false
  signOut()
  const refresh = () => localStorage.setItem(key, String(Date.now() + 120000))
  refresh()
  const timer = window.setInterval(refresh, 30000)
  current = id
  release = () => {
    clearInterval(timer)
    localStorage.removeItem(key)
  }
  return true
}

// Set up browser listeners after hydration and leave the lock intact across route changes.
export function watchSession() {
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) location.reload()
  }
  window.addEventListener('pagehide', signOut)
  window.addEventListener('pageshow', restore)
  return () => {
    window.removeEventListener('pagehide', signOut)
    window.removeEventListener('pageshow', restore)
  }
}
