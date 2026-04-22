#!/usr/bin/env node
import { createRequire } from 'node:module';
import { Command } from 'commander';
import { createInitCommand } from './commands/init.js';
import { createSessionsCommand } from './commands/sessions/index.js';
import { createScreenshotCommand } from './commands/screenshot.js';
import { createNavigateCommand } from './commands/navigate.js';
import { createSnapshotCommand } from './commands/snapshot.js';
import { createClickCommand } from './commands/click.js';
import { createTypeCommand } from './commands/type.js';
import { createHoverCommand } from './commands/hover.js';
import { createSelectCommand } from './commands/select.js';
import { createGoBackCommand } from './commands/go-back.js';
import { createGoForwardCommand } from './commands/go-forward.js';
import { createPressKeyCommand } from './commands/press-key.js';
import { createWaitCommand } from './commands/wait.js';
import { createConsoleLogsCommand } from './commands/console-logs.js';
import { createEvalCommand } from './commands/eval.js';
import { createFindCommand } from './commands/find.js';

const require = createRequire(import.meta.url);
const pkg = require('../package.json') as { version: string; description: string };

export const program = new Command();

program
  .name('use-browser')
  .version(pkg.version)
  .description('CLI tool to launch and control real Chromium browser windows via CDP');

program.addCommand(createInitCommand());
program.addCommand(createSessionsCommand());
program.addCommand(createScreenshotCommand());
program.addCommand(createNavigateCommand());
program.addCommand(createSnapshotCommand());
program.addCommand(createClickCommand());
program.addCommand(createTypeCommand());
program.addCommand(createHoverCommand());
program.addCommand(createSelectCommand());
program.addCommand(createGoBackCommand());
program.addCommand(createGoForwardCommand());
program.addCommand(createPressKeyCommand());
program.addCommand(createWaitCommand());
program.addCommand(createConsoleLogsCommand());
program.addCommand(createEvalCommand());
program.addCommand(createFindCommand());

async function main() {
  try {
    await program.parseAsync(process.argv);
    // Playwright keeps the event loop alive with open handles. Force clean exit
    // so the CLI terminates after each command. Chrome (detached + unref'd) survives.
    process.exit(0);
  } catch (err) {
    if (err instanceof Error) {
      process.stderr.write(`Error: ${err.message}\n`);
    } else {
      process.stderr.write(`Error: ${String(err)}\n`);
    }
    process.exit(1);
  }
}

main();
