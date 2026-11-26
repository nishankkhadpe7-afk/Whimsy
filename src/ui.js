import {
  ButtonStyle, EmbedBuilder, LabelBuilder, MessageFlags, ModalBuilder, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { templates } from './design.js';
import { templateOptions } from './commands.js';
import { button, noMentions, row } from './experience.js';

export const privateReply = data => ({ ...data, flags: MessageFlags.Ephemeral, allowedMentions: noMentions });
export const notice = (i, content) => i.replied || i.deferred
  ? i.followUp(privateReply({ content }))
  : i.reply(privateReply({ content }));

export function picker(custom = false) {
  const menu = new StringSelectMenuBuilder().setCustomId(custom ? 'owner:effect' : 'owner:template')
    .setPlaceholder(custom ? 'Choose the effect for your custom design' : 'Choose an animation template')
    .addOptions(custom ? templateOptions.filter(option => option.value !== 'custom') : templateOptions);
  return { content: custom ? 'Choose an effect for your custom design.' : 'What would you like to make?', components: [row(menu)] };
}

export function editor(ticket, mode, base) {
  const modal = new ModalBuilder().setCustomId('edit:' + ticket).setTitle(templates[mode][0]);
  function field(id, label, max, hint, paragraph = false, required = false) {
    const input = new TextInputBuilder().setCustomId(id).setMaxLength(max)
      .setStyle(paragraph ? TextInputStyle.Paragraph : TextInputStyle.Short).setRequired(required);
    if (hint) input.setPlaceholder(hint);
    modal.addLabelComponents(new LabelBuilder().setLabel(label).setTextInputComponent(input));
  }
  field('title', 'Title', 80, 'A little note for you', false, true);
  field('message', 'Message or story introduction', 1000, 'Write what you want them to see.', true, true);
  field('look', 'Theme | #RRGGBB | emoji', 70, 'friendly | #75AF9B | ✿');
  field('labels', 'Button labels, one per line', 420, 'replay=See it again', true);
  if (mode === 'custom' || base === 'story') {
    field('details', 'Custom buttons or story scenes (JSON)', 4000,
      base === 'story' ? 'Leave blank for the sample story. See the guide to write your own.'
        : '[{"label":"One more thing","text":"You made my day."}]', true);
  }
  return modal;
}

export function card(title, description) {
  return new EmbedBuilder().setTitle(title).setDescription(description).setColor(0xA898CB);
}

export const savedPreview = design => row(button('owner:preview:' + design.id, 'Play preview', ButtonStyle.Primary));

export function confirmation(ticket, design, recipient) {
  const embed = card('Ready to share?', `**Recipient**\n${recipient.label} · \`${recipient.id}\`\n\n` +
    `**Design**\n${design.title} · ${templates[design.mode][0]}\n\n**Message**\n${design.message}`);
  return { embeds: [embed], components: [
    savedPreview(design),
    row(button('owner:deliver:' + ticket, 'Confirm and send DM', ButtonStyle.Primary),
      button('owner:share:' + ticket, 'Create private code'), button('owner:cancel:' + ticket, 'Cancel')),
  ] };
}
