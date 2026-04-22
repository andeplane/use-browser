import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { captureSnapshot } from '../browser/actions.js';

const NavigateOptionsSchema = z.object({
  sessionId: z.string().min(1),
  url: z.string().url(),
  snapshot: z.boolean().default(false),
  json: z.boolean().default(false),
});

export function createNavigateCommand(): Command {
  const cmd = new Command('navigate');
  cmd
    .description('Navigate to a URL')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .requiredOption('--url <url>', 'URL to navigate to')
    .option('--snapshot', 'Append page snapshot to output after navigation', false)
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = NavigateOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        try {
          await page.goto(options.url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
        } catch (err) {
          if (err instanceof Error && err.message.includes('timeout')) {
            process.stderr.write(
              `Page did not load within 30 seconds (--sessionId ${options.sessionId}, --url ${options.url}).\n`
            );
            process.exit(2);
          }
          throw err;
        }

        const snap = options.snapshot ? await captureSnapshot(page) : undefined;

        if (options.json) {
          const out: Record<string, unknown> = { ok: true, url: options.url };
          if (snap) out.snapshot = snap;
          process.stdout.write(JSON.stringify(out) + '\n');
        } else {
          process.stdout.write(`Navigated to ${options.url}\n`);
          if (snap) {
            process.stdout.write(`- Page URL: ${snap.url}\n- Page Title: ${snap.title}\n- Page Snapshot\n\`\`\`yaml\n${snap.ariaTree}\n\`\`\`\n`);
          }
        }
      });
    });
  return cmd;
}
