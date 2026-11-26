import 'dotenv/config';
import { resolve } from 'node:path';

export function config(env = process.env) {
  const { DISCORD_TOKEN, CLIENT_ID, OWNER_ID } = env;
  if (!DISCORD_TOKEN?.trim() || !/^\d{17,20}$/.test(CLIENT_ID || '') || !/^\d{17,20}$/.test(OWNER_ID || '')) {
    throw new Error('Fill in DISCORD_TOKEN, CLIENT_ID and OWNER_ID in .env. IDs must contain digits only.');
  }
  return { token: DISCORD_TOKEN.trim(), clientId: CLIENT_ID, ownerId: OWNER_ID,
    dbPath: resolve(env.DB_PATH || 'data/animations.sqlite') };
}

export function logError(context, error) {
  console.error(new Date().toISOString(), context, {
    name: error?.name, code: error?.code, status: error?.status,
  });
}
