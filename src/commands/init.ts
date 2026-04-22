import { Command } from 'commander';
import crypto from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import { promises as fs } from 'node:fs';
import { z } from 'zod';
import { launchDetached, ChromiumNotInstalledError } from '../browser/launch.js';
import { connectToSession, disconnectBrowser } from '../browser/connect.js';
import { installConsoleLogCollector } from '../browser/actions.js';
import { SessionManager } from '../session/manager.js';

const InitOptionsSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(255).default(''),
  profile: z.string().optional(),
  json: z.boolean().default(false),
});

export function createInitCommand(): Command {
  const cmd = new Command('init');
  cmd
    .description('Launch a new detached browser session')
    .option('--name <name>', 'Human-readable label for the session')
    .option('--description <text>', 'Optional description', '')
    .option('--profile <name|path>', 'Chrome profile name (e.g. Default) or path to reuse login state')
    .option('--json', 'Output session metadata as JSON', false)
    .action(async (opts) => {
      const options = InitOptionsSchema.parse(opts);
      const id = crypto.randomUUID();
      const name = options.name ?? `session-${id.slice(0, 8)}`;
      const screenshotsDir = path.join(os.tmpdir(), `use-browser-screenshots-${id}`);
      await fs.mkdir(screenshotsDir, { recursive: true });

      try {
        const { pid, wsEndpoint, userDataDir } = await launchDetached(id, options.profile);

        // Install console log collector
        const { browser, context } = await connectToSession({
          id,
          name,
          description: options.description,
          pid,
          wsEndpoint,
          userDataDir,
          screenshotsDir,
          createdAt: new Date().toISOString(),
          status: 'active',
        });
        await installConsoleLogCollector(context);
        await disconnectBrowser(browser);

        const session = {
          id,
          name,
          description: options.description,
          pid,
          wsEndpoint,
          userDataDir,
          screenshotsDir,
          createdAt: new Date().toISOString(),
          status: 'active' as const,
        };

        await SessionManager.add(session);

        if (options.json) {
          process.stdout.write(JSON.stringify(session) + '\n');
        } else {
          process.stdout.write(
            [
              'Session started.',
              `ID:          ${id.slice(0, 8)}`,
              `Name:        ${name}`,
              `Description: ${options.description}`,
              `PID:         ${pid}`,
              `Endpoint:    ${wsEndpoint}`,
              `Screenshots: ${screenshotsDir}`,
            ].join('\n') + '\n'
          );
        }
      } catch (err) {
        if (err instanceof ChromiumNotInstalledError) {
          process.stderr.write(`Chromium is not installed. Run: npx playwright install chromium\n`);
          process.exit(2);
        }
        throw err;
      }
    });
  return cmd;
}
