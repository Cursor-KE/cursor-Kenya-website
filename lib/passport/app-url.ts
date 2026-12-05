export function getAppUrl (): string {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL
  if (fromEnv && fromEnv.trim()) return fromEnv.replace(/\/$/, '')
  return 'http://localhost:3000'
}
