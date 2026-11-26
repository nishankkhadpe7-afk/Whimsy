export const templates = {
  heart: ['Animated Heart', 'A pulsing heart with three colors and a hidden note.'],
  gift: ['Mystery Gift', 'An animated gift opening with a replayable reveal.'],
  typewriter: ['Typewriter Message', 'A note that appears in paced steps.'],
  story: ['Interactive Story', 'A branching story with pictures and choices.'],
  emoji: ['Animated Emoji', 'Four moods with animated Unicode frames.'],
  custom: ['Custom Message Creator', 'Pick an effect and add your own reveal buttons.'],
};

const themes = {
  romantic: ['#D887A8', '♡'],
  friendly: ['#75AF9B', '✿'],
  funny: ['#E6AE68', '✦'],
  mysterious: ['#9888CC', '☾'],
};

export const storyExample = [
  { title: 'A little detour', text: 'There are two paths. Which one would you take?', emoji: '🌙',
    choices: [{ label: 'Follow the stars', to: 2 }, { label: 'Follow the lanterns', to: 3 }] },
  { title: 'The overlook', text: 'You found a quiet place to watch the stars.', emoji: '✨' },
  { title: 'The garden', text: 'A lantern was waiting just for you.', emoji: '🏮' },
];

export class InputError extends Error {}

function clean(value, max, label, required = false) {
  if (value == null) value = '';
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) {
    throw new InputError(`Enter ${required ? '1 to' : 'up to'} ${max} characters for ${label}.`);
  }
  return value.trim();
}

function parseList(raw, fallback, label, min, max) {
  let list = fallback;
  if (raw.trim()) {
    try { list = JSON.parse(raw); }
    catch { throw new InputError(`${label} must be a valid JSON array. See the setup guide for examples.`); }
  }
  if (!Array.isArray(list) || list.length < min || list.length > max) {
    throw new InputError(`${label} must have ${min}–${max} entries.`);
  }
  return list;
}

function mediaUrl(value) {
  const url = clean(value, 500, 'image URL');
  if (!url) return '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) return parsed.href;
  } catch {}
  throw new InputError('Story images need an HTTPS image or GIF URL.');
}

export function makeDesign(mode, base, fields) {
  if (!Object.hasOwn(templates, mode)) throw new InputError('Choose an animation template.');
  if (mode !== 'custom') base = mode;
  if (!Object.hasOwn(templates, base) || base === 'custom') throw new InputError('Choose a custom effect.');
  const title = clean(fields.title, 80, 'title', true);
  const message = clean(fields.message, 1000, 'message', true);
  const [theme = 'friendly', color = '', emoji = '', ...extra] =
    (fields.look || 'friendly').trim().split('|').map(part => part.trim());
  if (extra.length || !Object.hasOwn(themes, theme) || (color && !/^#[0-9a-f]{6}$/i.test(color))) {
    throw new InputError('Use theme | #RRGGBB | emoji. Themes are friendly, romantic, funny and mysterious.');
  }
  const [defaultColor, defaultEmoji] = themes[theme];
  const labels = {};
  const actions = ['reveal', 'open', 'start', 'skip', 'replay', 'next', 'back', 'reset', 'happy', 'sad', 'excited', 'surprise'];
  for (const line of (fields.labels || '').split('\n').filter(line => line.trim())) {
    const index = line.indexOf('=');
    const action = line.slice(0, index).trim();
    if (index < 1 || !actions.includes(action)) throw new InputError('Use action=Label on each line for button labels.');
    labels[action] = clean(line.slice(index + 1), 60, 'button label', true);
  }
  let scenes = [];
  let buttons = [];
  const details = fields.details || '';
  if (base === 'story') {
    let input = details;
    if (mode === 'custom' && details.trim()) {
      let config;
      try { config = JSON.parse(details); } catch { throw new InputError('Custom story details require JSON.'); }
      if (!config || typeof config !== 'object' || Array.isArray(config)) {
        throw new InputError('Use a JSON object with scenes and buttons for a custom story.');
      }
      input = config.scenes === undefined ? '' : JSON.stringify(config.scenes);
      buttons = parseList(config.buttons === undefined ? '' : JSON.stringify(config.buttons), [], 'Custom buttons', 0, 3);
    }
    const list = parseList(input, storyExample, 'Scenes', 1, 12);
    scenes = list.map(scene => {
      if (!scene || typeof scene !== 'object' || Array.isArray(scene)) throw new InputError('Every scene must be an object.');
      const choices = scene.choices ?? [];
      if (!Array.isArray(choices) || choices.length > 4) throw new InputError('Use up to four choices per scene.');
      return {
        title: clean(scene.title, 80, 'scene title', true), text: clean(scene.text, 850, 'scene text', true),
        emoji: clean(scene.emoji, 24, 'scene emoji'), image: mediaUrl(scene.image),
        choices: choices.map(choice => {
          if (!choice || !Number.isInteger(choice.to) || choice.to < 1 || choice.to > list.length) {
            throw new InputError('Each choice needs a valid 1-based scene number in "to".');
          }
          return { label: clean(choice.label, 60, 'choice label', true), to: choice.to - 1 };
        }),
      };
    });
  } else if (mode === 'custom') {
    buttons = parseList(details, [], 'Custom buttons', 0, 3);
  }
  buttons = buttons.map(button => {
    if (!button || typeof button !== 'object') throw new InputError('Every custom button must be an object.');
    return { label: clean(button.label, 60, 'custom label', true), text: clean(button.text, 700, 'custom reveal', true) };
  });
  return { mode, base, title, message, theme, color: Number.parseInt((color || defaultColor).slice(1), 16),
    emoji: clean(emoji, 24, 'emoji') || defaultEmoji, labels, scenes, buttons };
}
