import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { getConsoleLogs } from '../browser/actions.js';
import type { ConsoleLog } from '../browser/actions.js';

const ConsoleLogsOptionsSchema = z.object({
  sessionId: z.string().min(1),
  level: z.enum(['log', 'warn', 'error', 'info', 'debug']).optional(),
  json: z.boolean().default(false),
});

export function createConsoleLogsCommand(): Command {
  const cmd = new Command('console-logs');
  cmd
    .description('Retrieve browser console output captured since session start')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .option('--level <level>', 'Filter by log level: log|warn|error|info|debug')
    .option('--json', 'Output as JSON array', false)
    .action(async (opts) => {
      const options = ConsoleLogsOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        let logs: ConsoleLog[] = await getConsoleLogs(page);
        if (options.level) {
          logs = logs.filter((l) => l.level === options.level);
        }
        if (options.json) {
          process.stdout.write(JSON.stringify(logs) + '\n');
        } else {
          if (logs.length === 0) {
            process.stdout.write('No console logs.\n');
          } else {
            for (const l of logs) {
              process.stdout.write(`[${l.level.padEnd(5)}] ${l.timestamp}  ${l.text}\n`);
            }
          }
        }
      });
    });
  return cmd;
}
