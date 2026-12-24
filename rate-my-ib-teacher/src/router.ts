import { useEffect, useState } from 'react'

/** Hash routing (#/teacher/abc) so the site works on GitHub Pages with no server rewrites. */
export type Route =
  | { name: 'browse' }
  | { name: 'teacher'; id: string }
  | { name: 'review'; id: string }
  | { name: 'add' }
  | { name: 'compare'; ids: string[] }
  | { name: 'guidelines' }
  | { name: 'stats' }
  | { name: 'match' }
  | { name: 'planner' }
  | { name: 'admin' }

export function parse(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const parts = path.split('/').filter(Boolean)
  const params = new URLSearchParams(query)
  if (parts[0] === 'teacher' && parts[1] && parts[2] === 'review') return { name: 'review', id: parts[1] }
  if (parts[0] === 'teacher' && parts[1]) return { name: 'teacher', id: parts[1] }
  if (parts[0] === 'add') return { name: 'add' }
  if (parts[0] === 'compare') return { name: 'compare', ids: (params.get('ids') ?? '').split(',').filter(Boolean) }
  if (parts[0] === 'guidelines') return { name: 'guidelines' }
  if (parts[0] === 'stats') return { name: 'stats' }
  if (parts[0] === 'match') return { name: 'match' }
  if (parts[0] === 'planner') return { name: 'planner' }
  if (parts[0] === 'admin') return { name: 'admin' }
  return { name: 'browse' }
}

export const href = {
  browse: () => '#/',
  teacher: (id: string) => `#/teacher/${id}`,
  review: (id: string) => `#/teacher/${id}/review`,
  add: () => '#/add',
  compare: (ids: string[]) => `#/compare?ids=${ids.join(',')}`,
  guidelines: () => '#/guidelines',
  stats: () => '#/stats',
  match: () => '#/match',
  planner: () => '#/planner',
  admin: () => '#/admin',
}

export function go(to: string) {
  window.location.hash = to
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash))
  useEffect(() => {
    const on = () => {
      setRoute(parse(window.location.hash))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
