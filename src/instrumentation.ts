/** Runs once before the server takes requests: a badly configured production server never starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV === 'production')
    (await import('./lib/production-check')).checkProduction()
}
