import { useId } from 'react'

/** The site mark: a speech bubble (students talking) with a star (rating) and a
 *  mortarboard on its corner (school). Same artwork as public/logo.svg. */
export function Logo({ size = 32, className = '' }: { size?: number; className?: string }) {
  // useId can contain characters that break url(#…), so keep it to safe ones.
  const id = `logo-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true">
  <defs>
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#6366f1"/>
      <stop offset="1" stopColor="#9333ea"/>
    </linearGradient>
  </defs>
  {/* speech bubble: "students talking" */}
  <path d="M16 14h32a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10H26l-11 9v-9.4A10 10 0 0 1 6 42V24a10 10 0 0 1 10-10z" fill={`url(#${id})`}/>
  {/* star: "rating" */}
  <path d="M32 21.5l3.2 6.6 7.2 1-5.2 5.1 1.2 7.2L32 38l-6.4 3.4 1.2-7.2-5.2-5.1 7.2-1z" fill="#fff"/>
  {/* mortarboard perched on the bubble's corner: "school" */}
  <g transform="translate(0 2) rotate(14 48 10)">
    <path d="M41 11.5v4.2c0 1.6 3.1 2.9 7 2.9s7-1.3 7-2.9v-4.2z" fill="#1e1b4b"/>
    <path d="M34 9.5 48 3l14 6.5L48 16z" fill="#1e1b4b"/>
    <path d="M59 10.8v7.4" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round"/>
    <circle cx="59" cy="19.2" r="1.9" fill="#fbbf24"/>
  </g>
</svg>
  )
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-lg font-extrabold tracking-tight whitespace-nowrap">
      <Logo size={36} />
      <span className="leading-none">
        Rate My <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">IB Teacher</span>
      </span>
    </span>
  )
}
