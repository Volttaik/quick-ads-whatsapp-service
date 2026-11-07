export class RateLimiter {
  constructor(intervalMs, jitterMs = 0) {
    this.intervalMs = intervalMs;
    this.jitterMs = Math.max(0, Number(jitterMs) || 0);
    this.nextAt = 0;
  }

  async wait(shouldAbort = () => false) {
    while (Date.now() < this.nextAt) {
      if (shouldAbort()) return false;
      await new Promise((resolve) => setTimeout(resolve, Math.min(250, this.nextAt - Date.now())));
    }
    const jitter = this.jitterMs ? Math.floor(Math.random() * this.jitterMs) : 0;
    this.nextAt = Date.now() + this.intervalMs + jitter;
    return true;
  }
}
