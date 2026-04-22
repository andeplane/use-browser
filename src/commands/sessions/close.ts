import { Command } from 'commander';
import { promises as fs } from 'node:fs';
import { z } from 'zod';
import { chromium } from 'playwright';
import { SessionManager, screenshotsDirForSession } from '../../session/manager.js';

const CloseOptionsSchema = z.object({
  sessionId: z.string().min(1),
  force: z.boolean().default(false),
  json: z.boolean().default(false),
});

export function createCloseCommand(): Command {
  const cmd = new Command('close');
  cmd
    .description('Close and clean up a session')
    .requiredOption('--sessionId <id>', 'Session ID to close')
    .option('--force', 'Kill the browser process by PID if graceful close fails', false)
    .option('--json', 'Output result as JSON', false)
    .action(async (opts) => {
      const options = CloseOptionsSchema.parse(opts);
      const session = await SessionManager.getById(options.sessionId).catch((err: Error) => {
        process.stderr.write(`Error: ${err.message}\n`);
        process.exit(1);
      });

      let forced = false;

      // Attempt graceful close
      let gracefulOk = false;
      try {
        const browser = await Promise.race([
          chromium.connectOverCDP(session.wsEndpoint),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), 10_000)
          ),
        ]);
        await Promise.race([
          browser.close(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('timeout')), 10_000)
          ),
        ]);
        gracefulOk = true;
      } catch {
        gracefulOk = false;
      }

      if (!gracefulOk) {
        if (!options.force) {
          process.stderr.write(
            `Browser did not respond within 10s. Try --force.\n`
          );
          process.exit(2);
        }
        // Force kill
        try {
          process.kill(session.pid, 'SIGKILL');
        } catch (err: any) {
          if (err.code !== 'ESRCH') throw err;
          // already dead — that's fine
        }
        forced = true;
      }

      // Clean up userDataDir (best effort)
      try {
        await fs.rm(session.userDataDir, { recursive: true, force: true });
      } catch {
        // ignore
      }

      // Clean up screenshots folder (best effort)
      try {
        await fs.rm(screenshotsDirForSession(session), { recursive: true, force: true });
      } catch {
        // ignore
      }

      await SessionManager.remove(session.id);

      const shortId = session.id.slice(0, 8);
      if (options.json) {
        process.stdout.write(JSON.stringify({ id: shortId, closed: true, forced }) + '\n');
      } else {
        process.stdout.write(`Session ${shortId} closed.\n`);
      }
    });
  return cmd;
}
