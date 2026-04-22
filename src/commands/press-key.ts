import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { pressKey } from '../browser/actions.js';

const PressKeyOptionsSchema = z.object({
  sessionId: z.string().min(1),
  key: z.string().min(1),
  json: z.boolean().default(false),
});

export function createPressKeyCommand(): Command {
  const cmd = new Command('press-key');
  cmd
    .description('Press a keyboard key')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .requiredOption('--key <key>', 'Key name, e.g. "Enter", "Tab", "Escape"')
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = PressKeyOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        await pressKey(page, options.key);
        if (options.json) {
          process.stdout.write(JSON.stringify({ ok: true }) + '\n');
        } else {
          process.stdout.write(`Pressed key: ${options.key}\n`);
        }
      });
    });
  return cmd;
}
