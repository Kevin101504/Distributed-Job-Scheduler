import { HeartbeatService } from './services/heartbeat.service.js';
import { SchedulerService } from './services/scheduler.service.js';
import { registerGracefulShutdown } from './services/gracefulShutdown.js';
import { createWorkerService, defaultWorkerRuntimeOptions } from './services/worker.service.js';

const workerService = createWorkerService(defaultWorkerRuntimeOptions());
const heartbeatService = new HeartbeatService(workerService, Number(process.env.WORKER_HEARTBEAT_INTERVAL_MS ?? 10000));
const schedulerService = new SchedulerService(workerService, Number(process.env.WORKER_POLL_INTERVAL_MS ?? 2000));

async function start(): Promise<void> {
  await workerService.initialize();
  heartbeatService.start();
  schedulerService.start();

  console.info(JSON.stringify({
    level: 'info',
    scope: 'worker',
    event: 'worker.started',
    workerId: workerService.getWorkerId(),
    heartbeatIntervalMs: Number(process.env.WORKER_HEARTBEAT_INTERVAL_MS ?? 10000),
    pollIntervalMs: Number(process.env.WORKER_POLL_INTERVAL_MS ?? 2000)
  }));
}

registerGracefulShutdown(async () => {
  schedulerService.stop();
  workerService.stopAcceptingJobs();
  await workerService.beginDrain();
  await workerService.waitForDrain();
  heartbeatService.stop();
  await workerService.completeShutdown();
});

void start().catch((error) => {
  console.error(JSON.stringify({
    level: 'error',
    scope: 'worker',
    event: 'worker.start_failed',
    error: error instanceof Error ? error.message : String(error)
  }));

  void workerService.completeShutdown()
    .catch(() => undefined)
    .finally(() => {
      process.exit(1);
    });
});
