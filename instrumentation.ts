/**
 * Starts the durable campaign scheduler with the server process. Next.js calls
 * this once per runtime; only the Node.js runtime owns the database and queue.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startScheduler } = await import('./src/lib/delivery-scheduler');
  startScheduler();
}
