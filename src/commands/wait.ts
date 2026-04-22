import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { waitSeconds } from '../browser/actions.js';

const WaitOptionsSchema = z.object({
  sessionId: z.string().min(1),
  time: z.coerce.number().int().min(0).max(60),
  json: z.boolean().default(false),
});

export function createWaitCommand(): Command {
  const cmd = new Command('wait');
  cmd
    .description('Wait for a specified number of seconds (max 60)')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .requiredOption('--time <seconds>', 'Number of seconds to wait (max 60)')
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = WaitOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        await waitSeconds(page, options.time);
        if (options.json) {
          process.stdout.write(JSON.stringify({ ok: true }) + '\n');
        } else {
          process.stdout.write(`Waited ${options.time} second(s).\n`);
        }
      });
    });
  return cmd;
}
