import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { findAndAct, captureSnapshot } from '../browser/actions.js';

const FindOptionsSchema = z.object({
  sessionId: z.string().min(1),
  by: z.enum(['role', 'text', 'label', 'placeholder', 'testid']),
  value: z.string().min(1),
  action: z.enum(['click', 'hover', 'fill']),
  name: z.string().optional(),
  text: z.string().optional(),
  snapshot: z.boolean().default(false),
  json: z.boolean().default(false),
});

export function createFindCommand(): Command {
  const cmd = new Command('find');
  cmd
    .description('Find an element and perform an action on it')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .requiredOption('--by <locator>', 'Locator strategy: role, text, label, placeholder, testid')
    .requiredOption('--value <value>', 'Value to match (e.g. role name, text content)')
    .requiredOption('--action <action>', 'Action to perform: click, hover, fill')
    .option('--name <name>', 'Accessible name filter (for --by role)')
    .option('--text <text>', 'Text to fill (for --action fill)')
    .option('--snapshot', 'Append page snapshot after action', false)
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = FindOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        await findAndAct(page, options.by, options.value, options.action, {
          name: options.name,
          fillText: options.text,
        });
        if (options.snapshot) {
          const snap = await captureSnapshot(page);
          if (options.json) {
            process.stdout.write(JSON.stringify(snap) + '\n');
          } else {
            process.stdout.write(
              `- Page URL: ${snap.url}\n- Page Title: ${snap.title}\n- Page Snapshot\n\`\`\`yaml\n${snap.ariaTree}\n\`\`\`\n`
            );
          }
        }
      });
    });
  return cmd;
}
