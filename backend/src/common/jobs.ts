import { waitUntil } from '@vercel/functions';
import type { RequestHandler } from 'express';

/**
 * Work that repeats: alert emails, auto-pause, open payments.
 * - On our own computer or server: a normal timer.
 * - On Vercel the API sleeps between visits, so a timer would stop in the middle of its work. There, a visit wakes the
 *   work that is due, and Vercel keeps the API awake until it is done. No visitors = nothing runs until the next one
 *   (vercel.json also makes one visit every morning).
 */
export const onVercel = Boolean(process.env.VERCEL);

/** How long an unused database connection stays open on Vercel (mysql.provider.ts). */
export const VERCEL_DB_IDLE_MS = 4_000;

interface Job { everyMs: number; run: () => Promise<void>; next: number }
const jobs = new Set<Job>();

/** Runs `run` every `everyMs`. `run` handles its own errors. Gives back a function that stops it. */
export function repeat(everyMs: number, run: () => Promise<void>): () => void {
  if (onVercel) {
    const job = { everyMs, run, next: 0 };
    jobs.add(job);
    return () => void jobs.delete(job);
  }
  const timer = setInterval(() => void run(), everyMs);
  timer.unref();
  return () => clearInterval(timer);
}

/** Only for Vercel: after each request, do the work that is due and let unused database connections close. */
export const workAfterRequest: RequestHandler = (_req, res, next) => {
  const answered = new Promise<void>((done) => res.once('close', done));
  waitUntil(answered.then(async () => {
    const now = Date.now();
    const due = [...jobs].filter((job) => job.next <= now);
    for (const job of due) job.next = now + job.everyMs;
    await Promise.allSettled(due.map((job) => job.run()));
    // A connection left open while the API sleeps is dead when it wakes up: stay until the pool has closed it
    await new Promise((done) => setTimeout(done, VERCEL_DB_IDLE_MS + 1_500));
  }));
  next();
};
