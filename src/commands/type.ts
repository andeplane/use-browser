import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { typeText, captureSnapshot } from '../browser/actions.js';

const TypeOptionsSchema = z.object({
  sessionId: z.string().min(1),
  element: z.string().min(1),
  text: z.string(),
  snapshot: z.boolean().default(false),
  json: z.boolean().default(false),
});

export function createTypeCommand(): Command {
  const cmd = new Command('type');
  cmd
    .description('Type text into a focused element')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .requiredOption('--element <ref>', 'ARIA element reference')
    .requiredOption('--text <text>', 'Text to type')
    .option('--snapshot', 'Append page snapshot after action', false)
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = TypeOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        await typeText(page, options.element, options.text);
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
