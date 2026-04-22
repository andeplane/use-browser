import { Command } from 'commander';
import { createListCommand } from './list.js';
import { createCloseCommand } from './close.js';

export function createSessionsCommand(): Command {
  const cmd = new Command('sessions');
  cmd.description('Manage browser sessions');
  cmd.addCommand(createListCommand());
  cmd.addCommand(createCloseCommand());
  return cmd;
}
