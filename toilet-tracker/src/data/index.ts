import { CloudRepo } from './cloud'
import { LocalRepo } from './local'
import type { Repo } from './repo'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const repo: Repo = url && key ? new CloudRepo(url, key) : new LocalRepo()
