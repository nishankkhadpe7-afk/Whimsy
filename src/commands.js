import { ApplicationIntegrationType, InteractionContextType, SlashCommandBuilder } from 'discord.js';
import { templates } from './design.js';

const command = (name, description) => new SlashCommandBuilder().setName(name).setDescription(description)
  .setIntegrationTypes(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)
  .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel);

const designOption = cmd => cmd.addStringOption(option =>
  option.setName('design').setDescription('Design ID from /my-messages').setRequired(true).setMaxLength(18));

export const commands = [
  command('create', 'Design a personal interactive message'),
  designOption(command('preview', 'Play a saved design in private')),
  designOption(command('send', 'Review a saved design and pick a recipient'))
    .addUserOption(option => option.setName('recipient').setDescription('The one person who can open it').setRequired(true)),
  command('templates', 'Browse the six animations'),
  command('my-messages', 'View saved designs and copy their IDs'),
  command('help', 'Learn how to create and open animations'),
  command('receive', 'Privately open a personal animation shared with you')
    .addStringOption(option => option.setName('code').setDescription('The code supplied by the sender')
      .setRequired(true).setMaxLength(18)),
].map(command => command.toJSON());

export const templateOptions = Object.entries(templates).map(([value, [label, description]]) => ({ value, label, description }));

export async function registerCommands(rest, route, clientId) {
  return rest.put(route(clientId), { body: commands });
}
