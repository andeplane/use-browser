import { Command } from 'commander';
import { promises as fs } from 'node:fs';
import { z } from 'zod';
import { chromium } from 'playwright';
import { SessionManager, screenshotsDirForSession } from '../../session/manager.js';

const CloseAllOptionsSchema = z.object({
  force: z.boolean().default(false),
  json: z.boolean().default(false),
});

export function createCloseAllCommand(): Command {
  const cmd = new Command('close-all');
  cmd
    .description('Close and clean up all sessions')
    .option('--force', 'Kill browser processes by PID if graceful close fails', false)
    .option('--json', 'Output result as JSON', false)
    .action(async (opts) => {
      const options = CloseAllOptionsSchema.parse(opts);
      const store = await SessionManager.load();

      if (store.sessions.length === 0) {
        if (options.json) {
          process.stdout.write(JSON.stringify([]) + '\n');
        } else {
          process.stdout.write('No sessions to close.\n');
        }
        return;
      }

      const results = await Promise.all(
        store.sessions.map(async (session) => {
          let forced = false;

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
              return { id: session.id.slice(0, 8), closed: false, forced: false, error: 'Browser did not respond within 10s. Try --force.' };
            }
            try {
              process.kill(session.pid, 'SIGKILL');
            } catch (err: any) {
              if (err.code !== 'ESRCH') throw err;
            }
            forced = true;
          }

          try {
            await fs.rm(session.userDataDir, { recursive: true, force: true });
          } catch {
            // ignore
          }

          try {
            await fs.rm(screenshotsDirForSession(session), { recursive: true, force: true });
          } catch {
            // ignore
          }

          await SessionManager.remove(session.id);

          return { id: session.id.slice(0, 8), closed: true, forced };
        })
      );

      if (options.json) {
        process.stdout.write(JSON.stringify(results) + '\n');
      } else {
        for (const r of results) {
          if (r.closed) {
            process.stdout.write(`Session ${r.id} closed${r.forced ? ' (forced)' : ''}.\n`);
          } else {
            process.stderr.write(`Session ${r.id} failed: ${r.error}\n`);
          }
        }
      }
    });
  return cmd;
}
