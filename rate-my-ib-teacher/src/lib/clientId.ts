/** A random per-browser id: lets us stop double reviews / double reports
 *  without asking anyone to sign up. It is not an identity — clearing site
 *  data resets it — so treat limits built on it as speed bumps, not walls. */
const KEY = 'rmibt:client-id'

export function clientId(): string {
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(KEY, id)
  }
  return id
}
