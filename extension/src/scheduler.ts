export class Scheduler {
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly intervalMs: number,
    private readonly callback: () => void | Promise<void>
  ) {}

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.callback(), this.intervalMs);
  }

  stop(): void {
    if (this.timer !== undefined) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  triggerNow(): void {
    void this.callback();
  }
}
