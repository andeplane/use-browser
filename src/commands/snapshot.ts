import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { captureSnapshot } from '../browser/actions.js';

const SnapshotOptionsSchema = z.object({
  sessionId: z.string().min(1),
  json: z.boolean().default(false),
});

export function createSnapshotCommand(): Command {
  const cmd = new Command('snapshot');
  cmd
    .description('Capture the current page state (URL, title, ARIA tree)')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = SnapshotOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        const snap = await captureSnapshot(page);
        if (options.json) {
          process.stdout.write(JSON.stringify(snap) + '\n');
        } else {
          process.stdout.write(
            `- Page URL: ${snap.url}\n- Page Title: ${snap.title}\n- Page Snapshot\n\`\`\`yaml\n${snap.ariaTree}\n\`\`\`\n`
          );
        }
      });
    });
  return cmd;
}
