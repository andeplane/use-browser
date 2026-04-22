import { Command } from 'commander';
import { SessionManager } from '../../session/manager.js';
import { probeEndpoint } from '../../browser/connect.js';

export function createListCommand(): Command {
  const cmd = new Command('list');
  cmd
    .description('List all sessions (active and inactive)')
    .option('--active-only', 'Show only active sessions', false)
    .option('--json', 'Output as JSON array', false)
    .action(async (opts) => {
      const store = await SessionManager.load();
      let sessions = store.sessions;

      // Probe all sessions concurrently
      const probeResults = await Promise.all(
        sessions.map((s) =>
          s.status === 'active' ? probeEndpoint(s.wsEndpoint, 1000) : Promise.resolve(false)
        )
      );

      // Mark stale sessions inactive
      await Promise.all(
        sessions.map(async (s, i) => {
          if (s.status === 'active' && !probeResults[i]) {
            await SessionManager.markInactive(s.id);
            s.status = 'inactive';
          }
        })
      );

      if (opts.activeOnly) {
        sessions = sessions.filter((s) => s.status === 'active');
      }

      if (opts.json) {
        process.stdout.write(JSON.stringify(sessions) + '\n');
        return;
      }

      if (sessions.length === 0) {
        process.stdout.write('No sessions found.\n');
        return;
      }

      const header = 'ID        NAME              DESCRIPTION                    STATUS    CREATED';
      const separator = '-'.repeat(header.length);
      process.stdout.write(header + '\n' + separator + '\n');

      for (const s of sessions) {
        const id = s.id.slice(0, 8).padEnd(9);
        const name = s.name.slice(0, 16).padEnd(17);
        const desc = (s.description ?? '').slice(0, 30).padEnd(31);
        const status = s.status.padEnd(9);
        const created = new Date(s.createdAt).toISOString().slice(0, 16).replace('T', ' ');
        process.stdout.write(`${id} ${name} ${desc} ${status} ${created}\n`);
      }
    });
  return cmd;
}
