import { WorkerService } from './worker.service.js';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function logEvent(event: string, details: Record<string, unknown>): void {
  console.info(JSON.stringify({ level: 'info', scope: 'heartbeat', event, ...details }));
}

export class HeartbeatService {
  private timer: NodeJS.Timeout | null = null;

  private running = false;

  private tickInFlight = false;

  constructor(
    private readonly workerService: WorkerService,
    private readonly intervalMs: number
  ) {}

  start(): void {
    if (this.running) {
      return;
    }

    this.running = true;
    void this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
  }

  stop(): void {
    this.running = false;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick(): Promise<void> {
    if (!this.running || this.tickInFlight) {
      return;
    }

    this.tickInFlight = true;

    try {
      await this.workerService.sendHeartbeat();
      await this.workerService.detectAndRecoverStaleWorkers();
      logEvent('heartbeat.sent', {
        workerId: this.workerService.getWorkerId(),
        activeJobs: this.workerService.getActiveJobCount(),
        runningJobs: this.workerService.getRunningJobCount()
      });
    } catch (error) {
      console.error(JSON.stringify({
        level: 'error',
        scope: 'heartbeat',
        event: 'heartbeat.failed',
        error: error instanceof Error ? error.message : String(error)
      }));
      await sleep(100);
    } finally {
      this.tickInFlight = false;
    }
  }
}
