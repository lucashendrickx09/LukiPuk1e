import { AddTeacher } from './components/AddTeacher'
import { Browse } from './components/Browse'
import { Compare, CompareTray } from './components/Compare'
import { Guidelines } from './components/Guidelines'
import { HallOfFame } from './components/HallOfFame'
import { Admin } from './components/Admin'
import { Logo, Wordmark } from './components/Logo'
import { Match } from './components/Match'
import { Planner } from './components/Planner'
import { ReviewForm } from './components/ReviewForm'
import { TeacherPage } from './components/TeacherPage'
import { DataProvider, useData } from './lib/data'
import { useEffect } from 'react'
import { resetLocalDemo } from './lib/store'
import { href, useRoute } from './router'

export default function App() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  )
}

function Shell() {
  const route = useRoute()
  const { store, error } = useData()

  // Count a page view on every navigation (admin pages aren't counted).
  useEffect(() => {
    const path = window.location.hash.replace(/^#/, '').split('?')[0] || '/'
    if (store && route.name !== 'admin') void store.trackView(path.slice(0, 100))
  }, [store, route])
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <nav className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
          <a href={href.browse()} aria-label="Rate My IB Teacher — home">
            <span className="hidden sm:block"><Wordmark /></span>
            <Logo size={36} className="sm:hidden" />
          </a>
          <div className="ml-auto flex items-center gap-1 text-sm font-medium">
            <a href={href.browse()} className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100">Teachers</a>
            <a href={href.stats()} className="rounded-lg px-3 py-2 whitespace-nowrap text-slate-600 hover:bg-slate-100">🏆<span className="hidden md:inline"> Hall of Fame</span></a>
            <a href={href.match()} className="hidden rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 md:block">Match</a>
            <a href={href.planner()} className="hidden rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 md:block">Planner</a>
            <a href={href.add()} className="rounded-lg bg-brand px-3 py-2 whitespace-nowrap text-white hover:bg-brand-dark">+ Add</a>
          </div>
        </nav>
      </header>

      {store?.mode === 'local' && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
          Demo mode — reviews are saved in this browser only, and the sample teachers are made up.{' '}
          <button className="font-semibold underline" onClick={() => { resetLocalDemo(); location.reload() }}>Reset demo</button>
        </div>
      )}
      {error && <div className="bg-rose-50 px-4 py-2 text-center text-sm text-rose-800">Couldn't load data: {error}</div>}

      <main className="mx-auto max-w-5xl px-4 py-6 pb-28">
        {route.name === 'browse' && <Browse />}
        {route.name === 'teacher' && <TeacherPage id={route.id} />}
        {route.name === 'review' && <ReviewForm key={route.id} id={route.id} />}
        {route.name === 'add' && <AddTeacher />}
        {route.name === 'compare' && <Compare ids={route.ids} />}
        {route.name === 'guidelines' && <Guidelines />}
        {route.name === 'stats' && <HallOfFame />}
        {route.name === 'match' && <Match />}
        {route.name === 'planner' && <Planner />}
        {route.name === 'admin' && <Admin />}
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400">
        Made by students, for students. Not affiliated with the International Baccalaureate Organization.{' '}
        <a className="underline" href={href.guidelines()}>Guidelines</a>
      </footer>

      {(route.name === 'browse' || route.name === 'teacher') && <CompareTray />}
    </div>
  )
}
