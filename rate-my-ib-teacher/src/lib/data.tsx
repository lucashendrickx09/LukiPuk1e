import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Review, Teacher } from '../types'
import { getStore, type Store } from './store'

interface Data {
  store: Store | null
  teachers: Teacher[]
  reviews: Review[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  reviewsFor: (teacherId: string) => Review[]
}

const Ctx = createContext<Data | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<Store | null>(null)
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const s = await getStore()
      setStore(s)
      const [t, r] = await Promise.all([s.listTeachers(), s.listReviews()])
      setTeachers(t)
      setReviews(r)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const byTeacher = useMemo(() => {
    const m = new Map<string, Review[]>()
    for (const r of reviews) m.set(r.teacher_id, [...(m.get(r.teacher_id) ?? []), r])
    return m
  }, [reviews])

  const value: Data = {
    store,
    teachers,
    reviews,
    loading,
    error,
    refresh,
    reviewsFor: (id) => byTeacher.get(id) ?? [],
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useData(): Data {
  const d = useContext(Ctx)
  if (!d) throw new Error('useData outside DataProvider')
  return d
}
