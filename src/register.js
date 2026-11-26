import { REST, Routes } from 'discord.js';
import { config, logError } from './config.js';
import { registerCommands } from './commands.js';

try {
  const { token, clientId } = config();
  const registered = await registerCommands(new REST({ version: '10', retries: 0 }).setToken(token),
    Routes.applicationCommands, clientId);
  console.log(`Registered ${registered.length} global commands.`);
} catch (error) {
  logError('Registration failed. Check .env and enable both installation contexts.', error);
  process.exitCode = 1;
}
