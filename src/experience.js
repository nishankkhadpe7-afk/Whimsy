import { fileURLToPath } from 'node:url';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';

const brand = 'A little something for you';
const hearts = [
  ['Rose', '🩷', 0xD887A8, 'heart-rose.gif'],
  ['Lavender', '💜', 0xAC91DC, 'heart-lavender.gif'],
  ['Sky', '🩵', 0x77B8D2, 'heart-sky.gif'],
];
const moods = {
  happy: ['🙂', '😊', '😄', '✨ 😄 ✨'],
  sad: ['😔', '🥺', '😢', '💙 😢 💙'],
  excited: ['😃', '🤩', '🎉 🤩', '🎉 🤩 🎉'],
  surprise: ['👀', '😯', '😲', '✨ 😲 ✨'],
};

export const noMentions = { parse: [], repliedUser: false };
export const row = (...components) => new ActionRowBuilder().addComponents(components);
export const button = (id, label, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);

export function assetFor({ design, state }) {
  if (design.base === 'heart') return hearts[state.hue ?? 0][3];
  if (design.base === 'gift' && state.open) return 'gift-open.gif';
  return null;
}

export function render(session, previousAsset) {
  const { design: d, state: s, id, rev, kind } = session;
  const embed = new EmbedBuilder().setTitle(d.title).setColor(d.color)
    .setFooter({ text: kind === 'preview' ? 'Private preview · ' + brand : brand });
  const control = (action, label, primary = false) =>
    button(`play:${id}:${rev}:${action}`, d.labels[action] || label,
      primary ? ButtonStyle.Primary : ButtonStyle.Secondary);
  let description = '';
  const rows = [];
  const asset = assetFor(session);
  if (asset) embed.setImage(`attachment://${asset}`);

  switch (d.base) {
    case 'heart': {
      const [name, emoji, color] = hearts[s.hue ?? 0];
      if (s.hue !== undefined) embed.setColor(color);
      description = `${d.emoji}  ${emoji}  **${name}**\n\n${s.revealed ? d.message : 'There’s a note tucked inside.'}`;
      rows.push(row(control('h0', 'Rose'), control('h1', 'Lavender'), control('h2', 'Sky'),
        s.revealed ? control('reset', 'Restart') : control('reveal', 'Read the note', true)));
      break;
    }
    case 'gift':
      description = s.open ? `${d.emoji}  **For you**\n\n${s.frame === 0 ? 'The ribbon is coming undone…' : d.message}`
        : `🎁  ${d.emoji}\n\nSomething is waiting under the ribbon.`;
      rows.push(row(s.open ? control('replay', 'Replay') : control('open', 'Open Gift', true)));
      break;
    case 'typewriter': {
      const text = s.complete ? d.message : s.frameText;
      description = `${d.emoji}\n\n${text || 'A note is ready when you are.'}`;
      rows.push(row(...(s.complete ? [control('replay', 'Replay', true)] : s.run
        ? [control('skip', 'Skip'), control('replay', 'Replay')]
        : [control('start', 'Start', true), control('skip', 'Skip')])));
      break;
    }
    case 'story': {
      const index = s.scene ?? 0;
      const scene = d.scenes[index];
      const history = s.history ?? [];
      description = `${scene.emoji || d.emoji}  **${scene.title}**\n\n${history.length === 0 ? d.message + '\n\n' : ''}${scene.text}`;
      if (scene.image) embed.setImage(scene.image);
      if (scene.choices.length) rows.push(row(...scene.choices.map((c, i) => control('c' + i, c.label, true))));
      const nav = [];
      if (history.length) nav.push(control('back', 'Back'));
      if (!scene.choices.length && !s.branch && index + 1 < d.scenes.length) nav.push(control('next', 'Next', true));
      nav.push(control('reset', 'Restart'));
      rows.push(row(...nav));
      break;
    }
    case 'emoji': {
      const frames = moods[s.mood];
      description = `${frames ? frames[s.frame ?? 0] : d.emoji}\n\n${d.message}`;
      rows.push(row(control('happy', 'Happy'), control('sad', 'Sad'), control('excited', 'Excited'),
        control('surprise', 'Surprised'), control('reset', 'Restart')));
      break;
    }
  }
  if (s.extra !== undefined) embed.addFields({ name: d.buttons[s.extra].label, value: d.buttons[s.extra].text });
  if (d.buttons.length) rows.push(row(...d.buttons.map((item, i) => control('x' + i, item.label))));
  const payload = { embeds: [embed.setDescription(description)], components: rows, allowedMentions: noMentions };
  if (asset !== (previousAsset ?? null)) {
    payload.attachments = [];
    if (asset) payload.files = [fileURLToPath(new URL('../assets/' + asset, import.meta.url))];
  }
  return payload;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export function transition({ design: d, state: s }, action) {
  const extra = /^x[0-2]$/.test(action) ? Number(action[1]) : -1;
  if (extra >= 0 && d.buttons[extra]) return { state: { ...s, extra } };
  if (action === 'reset') return { state: {} };

  switch (d.base) {
    case 'heart':
      if (action === 'reveal') return { state: { ...s, revealed: true } };
      if (/^h[0-2]$/.test(action)) return { state: { ...s, hue: Number(action[1]) } };
      break;
    case 'gift':
      if (action === 'open' || action === 'replay') return {
        state: { ...s, open: true, frame: 0, run: true }, frames: [{ frame: 1 }], interval: 1600,
      };
      break;
    case 'typewriter': {
      if (action === 'skip') return { state: { ...s, run: false, complete: true } };
      if (action === 'start' || action === 'replay') {
        const units = [...graphemes.segment(d.message)].map(x => x.segment);
        const step = Math.ceil(units.length / 6);
        const frames = [];
        for (let count = step; count < units.length; count += step) {
          frames.push({ frameText: units.slice(0, count).join('') + ' ▏' });
        }
        frames.push({ frameText: '', complete: true });
        return { state: { ...s, complete: false, frameText: '▏', run: true }, frames, interval: 1200 };
      }
      break;
    }
    case 'story': {
      const index = s.scene ?? 0;
      const history = s.history ?? [];
      const scene = d.scenes[index];
      const choice = /^c[0-3]$/.test(action) ? scene.choices[Number(action[1])] : null;
      if (action === 'back' && history.length) {
        return { state: { ...s, ...history.at(-1), history: history.slice(0, -1) } };
      }
      const next = action === 'next' && !scene.choices.length && !s.branch && index + 1 < d.scenes.length;
      if (choice || next) {
        const prior = [...history, { scene: index, branch: Boolean(s.branch) }].slice(-40);
        return { state: { ...s, scene: choice ? choice.to : index + 1, history: prior, branch: Boolean(choice) } };
      }
      break;
    }
    case 'emoji':
      if (Object.hasOwn(moods, action)) return {
        state: { ...s, mood: action, frame: 0, run: true },
        frames: moods[action].slice(1).map((_, i) => ({ frame: i + 1 })), interval: 1200,
      };
      break;
  }
  return null;
}

export function settledState(design, state) {
  if (!state.run) return state;
  const next = { ...state, run: false };
  if (design.base === 'typewriter') Object.assign(next, { complete: true, frameText: '' });
  if (design.base === 'gift') next.frame = 1;
  if (design.base === 'emoji') next.frame = moods[state.mood].length - 1;
  return next;
}
