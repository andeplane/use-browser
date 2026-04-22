import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { captureSnapshot } from '../browser/actions.js';

const GoForwardOptionsSchema = z.object({
  sessionId: z.string().min(1),
  snapshot: z.boolean().default(false),
  json: z.boolean().default(false),
});

export function createGoForwardCommand(): Command {
  const cmd = new Command('go-forward');
  cmd
    .description('Navigate forward in browser history')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .option('--snapshot', 'Append page snapshot after action', false)
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = GoForwardOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        await page.goForward({ timeout: 30_000 });
        const snap = options.snapshot ? await captureSnapshot(page) : undefined;
        if (options.json) {
          process.stdout.write(JSON.stringify({ ok: true, ...(snap ? { snapshot: snap } : {}) }) + '\n');
        } else if (snap) {
          process.stdout.write(
            `- Page URL: ${snap.url}\n- Page Title: ${snap.title}\n- Page Snapshot\n\`\`\`yaml\n${snap.ariaTree}\n\`\`\`\n`
          );
        } else {
          process.stdout.write('Navigated forward.\n');
        }
      });
    });
  return cmd;
}
