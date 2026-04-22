import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { clickElement, captureSnapshot } from '../browser/actions.js';

const ClickOptionsSchema = z.object({
  sessionId: z.string().min(1),
  element: z.string().min(1),
  snapshot: z.boolean().default(false),
  json: z.boolean().default(false),
});

export function createClickCommand(): Command {
  const cmd = new Command('click');
  cmd
    .description('Click a page element by ARIA reference')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .requiredOption('--element <ref>', 'ARIA element reference, e.g. \'link "More information..."\'')
    .option('--snapshot', 'Append page snapshot after action', false)
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = ClickOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        await clickElement(page, options.element);
        const snap = options.snapshot ? await captureSnapshot(page) : undefined;
        if (options.json) {
          process.stdout.write(JSON.stringify({ ok: true, ...(snap ? { snapshot: snap } : {}) }) + '\n');
        } else if (snap) {
          process.stdout.write(
            `- Page URL: ${snap.url}\n- Page Title: ${snap.title}\n- Page Snapshot\n\`\`\`yaml\n${snap.ariaTree}\n\`\`\`\n`
          );
        }
      });
    });
  return cmd;
}
