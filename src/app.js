import { makeDesign, InputError, templates } from './design.js';
import { button, render, row } from './experience.js';
import { makeRunner } from './runner.js';
import { card, confirmation, editor, notice, picker, privateReply, savedPreview } from './ui.js';

const minute = 60000;
const publicCommands = new Set(['help', 'templates', 'receive']);
const keyPattern = /^[a-f0-9]{18}$/;
export const isOwner = (i, ownerId) => i.user.id === ownerId;

export function deliveryError(error) {
  const code = Number(error?.code);
  if (code === 50007 || code === 50001 || code === 50013) {
    return 'Discord blocked the DM. The recipient’s privacy settings or the bot’s access may prevent delivery.';
  }
  if (code === 10013) return 'Discord could not find that user.';
  return 'Discord did not confirm delivery. Check whether they received it before trying again.';
}

export function makeApp({ store, ownerId, clientId, sendDM, log, sleep }) {
  const runner = makeRunner(store, log, sleep);
  const installUrl = `https://discord.com/oauth2/authorize?client_id=${clientId}&integration_type=1&scope=applications.commands`;

  async function present(i, design, kind) {
    await i.deferReply(privateReply({}));
    const session = store.session(i.user.id, design, kind);
    const message = await i.editReply(render(session));
    const live = store.getSession(session.id);
    if (live && !live.messageId) store.putSession({ ...live, messageId: message.id });
  }

  function lookup(id) {
    if (keyPattern.test(id || '')) return store.design(id);
    return undefined;
  }

  function listPage(offset) {
    const entries = store.list(offset);
    if (!entries.length) return { content: 'Use /create to save your first design.', components: [] };
    const controls = [];
    if (offset > 0) controls.push(button('owner:list:' + (offset - 10), 'Previous'));
    if (store.list(offset + 10).length) controls.push(button('owner:list:' + (offset + 10), 'Next'));
    return {
      embeds: [card('Your saved designs', entries.map(d =>
        `\`${d.id}\` · ${d.title} · ${templates[d.mode][0]}`).join('\n'))],
      components: controls.length ? [row(...controls)] : [],
    };
  }

  async function command(i) {
    const name = i.commandName;
    if (!publicCommands.has(name) && !isOwner(i, ownerId)) return notice(i, 'Only the configured owner can use this command.');
    switch (name) {
      case 'create': return i.reply(privateReply(picker()));
      case 'templates': return i.reply(privateReply({ embeds: [card('Choose an animation', Object.values(templates)
        .map(([title, detail]) => `**${title}**\n${detail}`).join('\n\n'))] }));
      case 'help': return i.reply(privateReply({ embeds: [card('Personal animations', isOwner(i, ownerId)
        ? 'Use /create and play the preview. Copy a design ID from /my-messages, then use /send with a Discord user. Review the confirmation and choose DM delivery or a private code.'
        : 'Open your bot DM and use its buttons. If someone shared a code, add this app to your Discord account and run /receive with the code.')]}));
      case 'my-messages': return i.reply(privateReply(listPage(0)));
      case 'preview': {
        const design = lookup(i.options.getString('design', true));
        return design ? present(i, design, 'preview') : notice(i, 'Find the design ID in /my-messages.');
      }
      case 'send': {
        const design = lookup(i.options.getString('design', true));
        if (!design) return notice(i, 'Find the design ID in /my-messages.');
        const user = i.options.getUser('recipient', true);
        if (user.bot || user.system) return notice(i, 'Pick a person as the recipient.');
        const recipient = { id: user.id, label: user.username };
        const ticket = store.ticket('confirm', { design, recipient }, 15 * minute);
        return i.reply(privateReply(confirmation(ticket, design, recipient)));
      }
      case 'receive': {
        const code = i.options.getString('code', true).trim().toLowerCase();
        const ticket = keyPattern.test(code) && store.ticketInfo(code);
        if (!ticket || ticket.kind !== 'share' || ticket.recipient.id !== i.user.id) {
          return notice(i, 'This code is invalid, expired, or reserved for another account.');
        }
        return present(i, ticket.design, 'share');
      }
    }
  }

  function shareResult(ticket, explanation = '') {
    const code = store.ticket('share', { design: ticket.design, recipient: ticket.recipient }, 7 * 24 * 60 * minute);
    return `${explanation}Copy these two lines to ${ticket.recipient.label}. Only that account can open the code for the next seven days.\n\n` +
      `Add the app to your Discord account: <${installUrl}>\nRun \`/receive code:${code}\` in a DM or a server where the command is available.`;
  }

  async function ownerAction(i, action, key) {
    if (!isOwner(i, ownerId)) return notice(i, 'Only the configured owner can use this control.');
    if (i.isStringSelectMenu()) {
      const value = i.values[0];
      if (!Object.hasOwn(templates, value)) return notice(i, 'Choose a valid template.');
      if (action === 'template' && value === 'custom') return i.update(picker(true));
      const mode = action === 'effect' ? 'custom' : value;
      if (!['effect', 'template'].includes(action) || value === 'custom') return;
      const ticket = store.ticket('edit', { mode, base: value }, 30 * minute);
      return i.showModal(editor(ticket, mode, value));
    }
    if (action === 'list' && /^\d{1,8}$/.test(key)) return i.update(listPage(Number(key)));
    if (!keyPattern.test(key || '')) return;
    if (action === 'preview') {
      const design = lookup(key);
      return design ? present(i, design, 'preview') : notice(i, 'This design is unavailable.');
    }
    if (!['deliver', 'share', 'cancel'].includes(action)) return;
    const ticket = store.takeTicket(key, 'confirm');
    if (!ticket) return notice(i, 'This confirmation was used or expired. Run /send again to review a new one.');
    if (action === 'cancel') return i.update({ content: 'Cancelled.', embeds: [], components: [] });
    if (action === 'share') return i.update({ content: shareResult(ticket), embeds: [], components: [] });
    await i.deferUpdate();
    const session = store.session(ticket.recipient.id, ticket.design, 'dm');
    let sent;
    try {
      sent = await sendDM(ticket.recipient.id, render(session));
    } catch (error) {
      // A transport failure may be ambiguous. Keep the session if Discord might have accepted it.
      if (Number(error?.status) >= 400 && Number(error?.status) < 500) store.deleteSession(session.id);
      log('DM delivery failed', error);
      return i.editReply({ content: shareResult(ticket, deliveryError(error) + ' '),
        embeds: [], components: [] });
    }
    const live = store.getSession(session.id);
    if (live && !live.messageId) store.putSession({ ...live, messageId: sent.id });
    return i.editReply({ content: `Delivered by the bot to ${ticket.recipient.label}.`, embeds: [], components: [] });
  }

  async function submit(i, key) {
    if (!isOwner(i, ownerId)) return notice(i, 'Only the configured owner can save a design.');
    const ticket = store.ticketInfo(key);
    if (!ticket || ticket.kind !== 'edit') return notice(i, 'This editor expired. Open /create again.');
    const fields = {};
    for (const name of ['title', 'message', 'look', 'labels']) fields[name] = i.fields.getTextInputValue(name);
    if (ticket.mode === 'custom' || ticket.base === 'story') fields.details = i.fields.getTextInputValue('details');
    const design = makeDesign(ticket.mode, ticket.base, fields);
    if (!store.takeTicket(key, 'edit')) return notice(i, 'This editor was already submitted.');
    const saved = store.saveDesign(design);
    return i.reply(privateReply({ embeds: [card('Design saved', `${saved.title}\n\nDesign ID: \`${saved.id}\`\nPreview it here, then use /send to choose a recipient.`)],
      components: [savedPreview(saved)] }));
  }

  async function handle(i) {
    try {
      if (i.isChatInputCommand()) return await command(i);
      if (i.isModalSubmit()) {
        const match = /^edit:([a-f0-9]{18})$/.exec(i.customId);
        if (match) return await submit(i, match[1]);
      }
      if (i.isButton() || i.isStringSelectMenu()) {
        const [prefix, name, key, action] = i.customId.split(':');
        if (prefix === 'owner') return await ownerAction(i, name, key);
        if (prefix === 'play' && i.isButton() && keyPattern.test(name) && /^\d+$/.test(key)) {
          return await runner.click(i, name, Number(key), action || '');
        }
      }
    } catch (error) {
      if (!(error instanceof InputError)) log('Interaction failed', error);
      try {
        await notice(i, error instanceof InputError ? error.message + ' Open /create to submit again.'
          : 'The action could not finish. If this happened during delivery, check with the recipient before sending again.');
      } catch (replyError) { log('Could not reply to interaction', replyError); }
    }
  }

  return { handle, stop: runner.stop, drain: runner.drain };
}
