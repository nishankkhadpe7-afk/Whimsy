import { Client, Events, GatewayIntentBits, Partials } from 'discord.js';
import { config, logError } from './config.js';
import { openStore } from './store.js';
import { makeApp } from './app.js';

async function main() {
  const settings = config();
  const client = new Client({ intents: [GatewayIntentBits.Guilds], partials: [Partials.Channel],
    rest: { retries: 0 }, allowedMentions: { parse: [], repliedUser: false } });
  const store = openStore(settings.dbPath);
  store.prune();
  const app = makeApp({ ...settings, store, log: logError, sendDM: async (id, payload) => {
    const dm = await client.users.createDM(id);
    return dm.send(payload);
  } });
  const running = new Set();
  client.on(Events.InteractionCreate, interaction => {
    const task = app.handle(interaction);
    running.add(task);
    void task.finally(() => running.delete(task));
  });
  client.on(Events.Error, error => logError('Discord client error', error));
  client.on(Events.ShardError, error => logError('Discord gateway error', error));
  client.once(Events.ClientReady, async ready => {
    if (ready.application.id !== settings.clientId) {
      console.error('CLIENT_ID does not match the application for this token.');
      await shutdown(1);
    } else {
      console.log(`Online as ${ready.user.tag}. Press Ctrl+C to stop.`);
    }
  });
  const cleanup = setInterval(() => store.prune(), 60 * 60 * 1000).unref();
  let closing = false;
  async function shutdown(code = 0) {
    if (closing) return;
    closing = true;
    clearInterval(cleanup);
    client.removeAllListeners(Events.InteractionCreate);
    app.stop();
    await Promise.allSettled(running);
    app.stop();
    await app.drain();
    client.destroy();
    store.close();
    process.exitCode = code;
  }
  process.once('SIGINT', () => { void shutdown(); });
  process.once('SIGTERM', () => { void shutdown(); });
  try { await client.login(settings.token); }
  catch (error) {
    logError('Login failed. Check DISCORD_TOKEN and your connection.', error);
    await shutdown(1);
  }
}

try { await main(); }
catch (error) {
  logError('Startup failed. Check .env, Node version and database path.', error);
  process.exitCode = 1;
}
