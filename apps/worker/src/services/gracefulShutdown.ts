export interface ShutdownTarget {
  beginDrain: () => Promise<void>;
  waitForDrain: () => Promise<void>;
  completeShutdown: () => Promise<void>;
}

type ShutdownHandler = () => Promise<void>;

export function registerGracefulShutdown(handler: ShutdownHandler): void {
  let shuttingDown = false;

  const onSignal = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.info(JSON.stringify({ level: 'info', scope: 'shutdown', event: 'signal.received', signal }));

    try {
      await handler();
      process.exit(0);
    } catch (error) {
      console.error(JSON.stringify({
        level: 'error',
        scope: 'shutdown',
        event: 'shutdown.failed',
        error: error instanceof Error ? error.message : String(error)
      }));
      process.exit(1);
    }
  };

  process.once('SIGINT', () => {
    void onSignal('SIGINT');
  });

  process.once('SIGTERM', () => {
    void onSignal('SIGTERM');
  });
}
