import { Command } from 'commander';
import { z } from 'zod';
import { runWithSession } from '../browser/connect.js';
import { evaluateScript } from '../browser/actions.js';

const EvalOptionsSchema = z.object({
  sessionId: z.string().min(1),
  script: z.string().min(1),
  json: z.boolean().default(false),
});

export function createEvalCommand(): Command {
  const cmd = new Command('eval');
  cmd
    .description('Execute JavaScript in the page and return the result')
    .requiredOption('--sessionId <id>', 'Session ID to target')
    .requiredOption('--script <js>', 'JavaScript expression to evaluate')
    .option('--json', 'Output as JSON', false)
    .action(async (opts) => {
      const options = EvalOptionsSchema.parse(opts);
      await runWithSession(options.sessionId, async ({ page }) => {
        const result = await evaluateScript(page, options.script);
        if (options.json) {
          process.stdout.write(JSON.stringify({ result }) + '\n');
        } else {
          process.stdout.write(JSON.stringify(result, null, 2) + '\n');
        }
      });
    });
  return cmd;
}
