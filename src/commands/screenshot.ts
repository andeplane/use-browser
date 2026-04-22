import { Command } from 'commander';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { takeScreenshot } from '../browser/actions.js';
import { screenshotsDirForSession } from '../session/manager.js';
import type { Session } from '../session/types.js';

function defaultOutputPath(session: Session): string {
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15);
  return path.join(screenshotsDirForSession(session), `screenshot-${ts}.png`);
}

const ScreenshotOptionsSchema = z.object({
  sessionId: z.string().min(1),
  output: z.string().optional(),
  json: z.boolean().default(false),
});

export function createScreenshotCommand(): Command {
  const cmd = new Command('screenshot');
  cmd
    .description('Capture the current viewport as a PNG')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .option('--output <path>', 'File path to save PNG')
    .option('--json', 'Output base64-encoded PNG as JSON', false)
    .action(async (opts) => {
      const options = ScreenshotOptionsSchema.parse(opts);

      await runWithSession(options.sessionId, async ({ page, session }) => {
        // Ensure the session screenshots folder exists (safety net for old sessions)
        const dir = screenshotsDirForSession(session);
        await fs.mkdir(dir, { recursive: true });

        const outputPath = options.output ?? defaultOutputPath(session);
        const buf = await takeScreenshot(page);
        await fs.writeFile(outputPath, buf);

        if (options.json) {
          process.stdout.write(
            JSON.stringify({ path: outputPath, base64: buf.toString('base64'), mimeType: 'image/png' }) + '\n'
          );
        } else {
          process.stdout.write(`Screenshot saved to ${outputPath}\n`);
        }
      });
    });
  return cmd;
}
