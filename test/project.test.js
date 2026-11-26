import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { MessageFlags, REST, Routes } from 'discord.js';
import { commands, registerCommands } from '../src/commands.js';
import { makeDesign } from '../src/design.js';
import { render, transition } from '../src/experience.js';
import { openStore } from '../src/store.js';
import { deliveryError, makeApp } from '../src/app.js';

const owner = '100000000000000001';
const friend = '100000000000000002';
const other = '100000000000000003';
const content = { title: 'A note', message: 'Hello there 👩🏽‍🚀, this is a long enough note to test a few frames.' };
const design = (mode, base = mode, fields = {}) => makeDesign(mode, base, { ...content, ...fields });

function interaction(type, user = owner, options = {}) {
  const calls = [];
  const i = {
    calls, user: { id: user }, message: { id: 'message' }, ...options,
    isChatInputCommand: () => type === 'command',
    isModalSubmit: () => type === 'modal',
    isStringSelectMenu: () => type === 'select',
    isButton: () => type === 'button',
  };
  for (const method of ['reply', 'followUp', 'update', 'showModal', 'deferReply', 'deferUpdate', 'editReply']) {
    i[method] = async payload => {
      calls.push([method, payload]);
      if (method.startsWith('defer')) i.deferred = true;
      if (method === 'reply') i.replied = true;
      return { id: i.message.id };
    };
  }
  return i;
}
const slash = (commandName, user, options = {}) => interaction('command', user, {
  commandName, options: { getString: name => options[name], getUser: () => options.recipient },
});
const click = (customId, user) => interaction('button', user, { customId });
const firstId = (payload, rowIndex = 0, buttonIndex = 0) =>
  payload.components[rowIndex].components[buttonIndex].toJSON().custom_id;

function fixture(t, options = {}) {
  const store = options.store ?? openStore(':memory:');
  const errors = [];
  const app = makeApp({ store, ownerId: owner, clientId: other, log: (...args) => errors.push(args),
    sendDM: async () => ({ id: 'message' }), ...options });
  t.after(async () => { app.stop(); await app.drain(); store.close(); });
  return { store, app, errors };
}

test('global slash registration sends command definitions using both installs and three contexts', async () => {
  const registration = await registerCommands({ put: (route, data) => ({ route, ...data }) },
    Routes.applicationCommands, other);
  assert.equal(registration.route, '/applications/' + other + '/commands');
  assert.deepEqual(commands.map(c => c.name), ['create', 'preview', 'send', 'templates', 'my-messages', 'help', 'receive']);
  for (const cmd of registration.body) {
    assert.deepEqual(cmd.integration_types, [0, 1]);
    assert.deepEqual(cmd.contexts, [0, 1, 2]);
  }
  assert.equal(commands[2].options[1].type, 6);
});

test('all template payloads serialize and bundled GIFs are present', async () => {
  const store = openStore(':memory:');
  try {
    for (const mode of ['heart', 'gift', 'typewriter', 'story', 'emoji', 'custom']) {
      const d = design(mode, 'heart');
      const session = store.session(owner, d, 'preview');
      const output = render(session);
      assert.equal(output.embeds[0].toJSON().title, content.title);
      for (const row of output.components) assert.ok(row.toJSON().components.length <= 5);
      for (const file of output.files ?? []) assert.equal((await readFile(file)).subarray(0, 3).toString(), 'GIF');
    }
    const gift = store.session(owner, design('gift'), 'dm', { open: true, frame: 0 });
    assert.match(render(gift).embeds[0].toJSON().image.url, /gift-open.gif/);
    assert.match(render(gift).embeds[0].toJSON().description, /ribbon/);
    const lavender = store.session(owner, design('heart'), 'dm', { hue: 1 });
    assert.match(render(lavender).embeds[0].toJSON().image.url, /lavender/);
  } finally { store.close(); }
});

test('story choices, back, linear next, custom reveal and validation', () => {
  const d = design('story');
  const second = transition({ design: d, state: {} }, 'c0').state;
  assert.equal(second.scene, 1);
  assert.equal(transition({ design: d, state: second }, 'next'), null);
  assert.equal(transition({ design: d, state: second }, 'back').state.scene, 0);
  const linear = design('story', 'story', { details: '[{"title":"One","text":"Hi"},{"title":"Two","text":"Bye"}]' });
  assert.equal(transition({ design: linear, state: {} }, 'next').state.scene, 1);
  const custom = design('custom', 'gift', { details: '[{"label":"PS","text":"See you soon."}]' });
  const session = { design: custom, state: { extra: 0 }, id: 'test', rev: 0 };
  assert.equal(render(session).embeds[0].toJSON().fields[0].value, 'See you soon.');
  assert.throws(() => design('story', 'story', { details: '[{"title":"A","text":"B","choices":[{"to":2}]}]' }), /scene number/);
  assert.throws(() => design('heart', 'heart', { look: 'friendly | orange' }), /RRGGBB/);
});

test('owner guards apply to commands, selects and modals; owner can save and preview', async t => {
  const { app, store } = fixture(t);
  for (const i of [slash('create', friend), interaction('select', friend, { customId: 'owner:template' }),
    interaction('modal', friend, { customId: 'edit:000000000000000001' })]) {
    await app.handle(i);
    assert.match(i.calls[0][1].content, /owner/);
    assert.equal(i.calls[0][1].flags, MessageFlags.Ephemeral);
  }
  const create = slash('create');
  await app.handle(create);
  const select = interaction('select', owner, { customId: 'owner:template', values: ['custom'] });
  await app.handle(select);
  assert.equal(firstId(select.calls[0][1]), 'owner:effect');
  const effect = interaction('select', owner, { customId: 'owner:effect', values: ['heart'] });
  await app.handle(effect);
  const modal = effect.calls[0][1].toJSON();
  assert.equal(modal.components.length, 5);
  const submit = interaction('modal', owner, { customId: modal.custom_id,
    fields: { getTextInputValue: name => content[name] || '' } });
  await app.handle(submit);
  assert.equal(store.list().length, 1);
  const preview = click(firstId(submit.calls[0][1]));
  await app.handle(preview);
  assert.deepEqual(preview.calls.map(c => c[0]), ['deferReply', 'editReply']);
  assert.equal(preview.calls[0][1].flags, MessageFlags.Ephemeral);
});

test('one confirmed DM attempt, clear failure and recipient-bound voluntary opening', async t => {
  let attempts = 0;
  const { app, store } = fixture(t, { sendDM: async id => {
    assert.equal(id, friend);
    attempts++;
    throw Object.assign(new Error(), { code: 50007, status: 403 });
  } });
  const saved = store.saveDesign(design('heart'));
  const send = slash('send', owner, { design: saved.id, recipient: { id: friend, username: 'friend' } });
  await app.handle(send);
  assert.equal(attempts, 0);
  const confirm = firstId(send.calls[0][1], 1);
  const a = click(confirm), b = click(confirm);
  await Promise.all([app.handle(a), app.handle(b)]);
  assert.equal(attempts, 1);
  assert.match(b.calls[0][1].content, /used or expired/);
  const reply = a.calls.at(-1)[1].content;
  assert.match(reply, /Discord blocked the DM/);
  const code = /code:([a-f0-9]{18})/.exec(reply)[1];
  const unauthorized = slash('receive', other, { code });
  await app.handle(unauthorized);
  assert.match(unauthorized.calls[0][1].content, /another account/);
  const recipient = slash('receive', friend, { code });
  await app.handle(recipient);
  assert.equal(recipient.calls[0][1].flags, MessageFlags.Ephemeral);
  assert.match(firstId(recipient.calls[1][1]), /^play:/);
  assert.match(deliveryError({ code: 10013 }), /find/);
});

test('cancel and voluntary code do not send a DM', async t => {
  const { app, store, errors } = fixture(t, { sendDM: async () => { throw new Error('unexpected send'); } });
  const saved = store.saveDesign(design('gift'));
  for (const [index, pattern] of [[1, /\/receive code/], [2, /Cancelled/]]) {
    const send = slash('send', owner, { design: saved.id, recipient: { id: friend, username: 'friend' } });
    await app.handle(send);
    const control = click(firstId(send.calls[0][1], 1, index));
    await app.handle(control);
    assert.match(control.calls[0][1].content, pattern);
  }
  assert.equal(errors.length, 0);
});

test('successful delivery binds message ID and only the addressed recipient can reveal', async t => {
  let delivered;
  const { app, store } = fixture(t, { sendDM: async (id, payload) => {
    assert.equal(id, friend);
    delivered = payload;
    return { id: 'message' };
  } });
  const saved = store.saveDesign(design('heart'));
  const send = slash('send', owner, { design: saved.id, recipient: { id: friend, username: 'friend' } });
  await app.handle(send);
  const confirm = click(firstId(send.calls[0][1], 1));
  await app.handle(confirm);
  assert.match(confirm.calls.at(-1)[1].content, /Delivered/);
  const action = firstId(delivered, 0, 3);
  const wrongUser = click(action, other);
  const wrongMessage = click(action, friend);
  wrongMessage.message.id = 'copied';
  for (const i of [wrongUser, wrongMessage]) {
    await app.handle(i);
    assert.match(i.calls[0][1].content, /reserved/);
  }
  const valid = click(action, friend);
  await app.handle(valid);
  assert.match(valid.calls.at(-1)[1].embeds[0].toJSON().description, /Hello there/);
  const duplicate = click(action, friend);
  await app.handle(duplicate);
  assert.match(duplicate.calls.at(-1)[1].content, /button has changed/);
});

test('typewriter paces edits, skips cleanly, and concurrent sessions stay independent', async t => {
  const timers = [];
  const sleep = (ms, _value, { signal }) => new Promise((resolve, reject) => {
    const abort = () => reject(Object.assign(new Error(), { name: 'AbortError' }));
    signal.addEventListener('abort', abort, { once: true });
    timers.push({ ms, advance() { signal.removeEventListener('abort', abort); resolve(); } });
  });
  const { app, store } = fixture(t, { sleep });
  const a = store.session(friend, design('typewriter'), 'dm');
  const b = store.session(other, design('emoji'), 'dm');
  const ia = click(firstId(render(a)), friend);
  const ib = click(firstId(render(b)), other);
  await Promise.all([app.handle(ia), app.handle(ib)]);
  assert.deepEqual(timers.map(x => x.ms), [1200, 1200]);
  timers[0].advance();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(store.getSession(a.id).state.frameText, /▏/);
  const skip = click(firstId(ia.calls.at(-1)[1]), friend);
  await app.handle(skip);
  const editCount = ia.calls.length;
  timers[2].advance();
  timers[1].advance();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ia.calls.length, editCount);
  assert.equal(store.getSession(a.id).state.complete, true);
  assert.equal(store.getSession(b.id).state.frame, 1);
});

test('saved designs and recipient state survive a SQLite reopen after an interrupted animation', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'discord-animation-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'test.sqlite');
  const before = openStore(path);
  const saved = before.saveDesign(design('typewriter'));
  const session = before.session(friend, saved, 'dm', { frameText: 'Hi ▏', run: true });
  const active = { ...session, rev: 2, messageId: 'message' };
  before.putSession(active);
  before.close();
  const { app, store } = fixture(t, { store: openStore(path) });
  assert.equal(store.design(saved.id).message, content.message);
  const skip = click(firstId(render(active)), friend);
  await app.handle(skip);
  assert.equal(store.getSession(session.id).state.complete, true);
  assert.equal(store.getSession(session.id).rev, 3);
});

test('discord.js REST follows Retry-After after a mocked Discord 429', async t => {
  let hits = 0;
  let first;
  let elapsed;
  const server = createServer((req, res) => {
    hits++;
    res.setHeader('Content-Type', 'application/json');
    if (hits === 1) {
      first = Date.now();
      res.writeHead(429, { 'Retry-After': '0.075', 'X-RateLimit-Scope': 'global', 'X-RateLimit-Global': 'true' });
      return res.end(JSON.stringify({ message: 'Too Many Requests', retry_after: 0.075, global: true }));
    }
    elapsed = Date.now() - first;
    res.end('[]');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const rest = new REST({ api: 'http://127.0.0.1:' + server.address().port, retries: 0, offset: 0 }).setToken('test-only');
  assert.deepEqual(await registerCommands(rest, Routes.applicationCommands, other), []);
  assert.equal(hits, 2);
  assert.ok(elapsed >= 65);
});

test('a visible revision can be recovered after an ambiguous Discord edit failure', async t => {
  const { app, store } = fixture(t);
  const session = store.session(friend, design('heart'), 'dm');
  const reveal = click(firstId(render(session), 0, 3), friend);
  let visible;
  reveal.editReply = async payload => { visible = payload; throw new Error('connection interrupted'); };
  await app.handle(reveal);
  assert.equal(store.getSession(session.id).rev, 0);
  assert.equal(store.getSession(session.id).pending.rev, 1);
  const reset = click(firstId(visible, 0, 3), friend);
  await app.handle(reset);
  assert.equal(store.getSession(session.id).rev, 2);
  assert.deepEqual(store.getSession(session.id).state, {});
});
