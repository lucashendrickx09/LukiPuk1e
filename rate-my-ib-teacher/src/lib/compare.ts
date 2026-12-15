import { useEffect, useState } from 'react'

/** The "compare" tray: up to 3 teacher ids, kept for the session. */
const KEY = 'rmibt:compare'
export const MAX_COMPARE = 3
const listeners = new Set<() => void>()

const read = (): string[] => JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
const write = (ids: string[]) => {
  sessionStorage.setItem(KEY, JSON.stringify(ids))
  listeners.forEach((l) => l())
}

export function toggleCompare(id: string) {
  const ids = read()
  if (ids.includes(id)) write(ids.filter((x) => x !== id))
  else if (ids.length < MAX_COMPARE) write([...ids, id])
}
export const clearCompare = () => write([])

export function useCompare(): string[] {
  const [ids, setIds] = useState(read)
  useEffect(() => {
    const l = () => setIds(read())
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return ids
}
