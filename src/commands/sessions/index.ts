import { Command } from 'commander';
import { createListCommand } from './list.js';
import { createCloseCommand } from './close.js';
import { createCloseAllCommand } from './close-all.js';

export function createSessionsCommand(): Command {
  const cmd = new Command('sessions');
  cmd.description('Manage browser sessions');
  cmd.addCommand(createListCommand());
  cmd.addCommand(createCloseCommand());
  cmd.addCommand(createCloseAllCommand());
  return cmd;
}
