import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { captureSnapshot } from '../browser/actions.js';

const SnapshotOptionsSchema = z.object({
  sessionId: z.string().min(1),
  interactive: z.boolean().default(false),
  compact: z.boolean().default(false),
  depth: z.coerce.number().int().positive().optional(),
  selector: z.string().optional(),
  json: z.boolean().default(false),
});

export function createSnapshotCommand(): Command {
  const cmd = new Command('snapshot');
  cmd
    .description('Capture the current page state (URL, title, ARIA tree)')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .option('-i, --interactive', 'Only interactive elements (buttons, links, inputs)', false)
    .option('-c, --compact', 'Remove empty structural nodes', false)
    .option('-d, --depth <n>', 'Limit ARIA tree depth')
    .option('-s, --selector <sel>', 'Scope snapshot to a CSS selector')
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = SnapshotOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        const snap = await captureSnapshot(page, {
          interactive: options.interactive,
          compact: options.compact,
          depth: options.depth,
          selector: options.selector,
        });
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
