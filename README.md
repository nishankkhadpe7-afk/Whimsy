# Personal Discord DM Animations

A Discord bot for sending one person an interactive note. Build and preview a design inside Discord, choose a user, then review the recipient and message before sending. The bot delivers the message from its own account. If the DM is blocked, share a private code that the recipient can open themselves.

Start with [SETUP_GUIDE.md](SETUP_GUIDE.md) for the Windows walkthrough and troubleshooting.

| Template | What the recipient can do |
| --- | --- |
| Animated Heart | Change between rose, lavender and sky GIFs, reveal the note and restart. |
| Mystery Gift | Open a present, watch the bundled GIF play, read the surprise and replay it. |
| Typewriter Message | Start the note, skip to the full text and replay. |
| Interactive Story | Pick a path, go back through choices or restart. Linear scenes also have Next. |
| Animated Emoji | Play happy, sad, excited or surprised Unicode sequences. |
| Custom Message Creator | Use any of the five effects and add up to three labeled buttons that reveal extra text. |

| Discord command | Access | Purpose |
| --- | --- | --- |
| `/create` | Owner | Pick an effect, enter the design in a modal and save it. |
| `/preview design` | Owner | Play a saved design privately. |
| `/send design recipient` | Owner | Choose a person with Discord’s user picker, review the content and confirm delivery or create a code. |
| `/my-messages` | Owner | Browse saved designs and copy an ID. |
| `/templates` | Everyone | Browse the templates privately. |
| `/help` | Everyone | Show the workflow privately. |
| `/receive code` | Addressed recipient | Open a shared design in a private interaction. |

## Runtime

Use Node.js 24 LTS, version 24.17 or later in the 24.x series. The project uses discord.js 14.28.1, dotenv, and Node’s built-in SQLite. Run one bot process per application/database. The default database is `data/animations.sqlite`; set `DB_PATH` in `.env` to override it. Keep the database private because it stores message text and recipient IDs. Close the bot before backing up the database file and any accompanying WAL/SHM files.

Saved designs persist. Direct DM sessions accept clicks for 90 days. Private preview and claim sessions last up to an hour and may disappear sooner when Discord clears the ephemeral message. Share codes expire after seven days, and only the selected account can use them. The bot must be online to respond. After a restart, continue with the displayed buttons. If an animation was interrupted, use Skip, Replay, Restart or a mood button as available.

Frames use spaced, awaited edits and discord.js handles Discord’s REST rate limits. Preview, delivery and claims use independent SQLite sessions. The bot performs one delivery action per confirmation. If Discord provides an ambiguous network result, check with the recipient before creating a new confirmation.

## Source and tests

- `src/index.js` starts the Gateway client. `src/register.js` registers the global commands for this app.
- `src/app.js` handles authoring, delivery and voluntary claims. `src/ui.js` builds modals and management views.
- `src/design.js` validates designs. `src/experience.js` renders and advances them. `src/runner.js` coordinates edits and animation timing.
- `src/store.js` persists designs, sessions and expiring confirmations/codes.
- `assets/` contains original, bundled GIFs. Story image or GIF URLs are supplied by the creator and loaded by Discord. Use a source you’re comfortable showing to the recipient.
- `npm test` runs offline tests, including a local HTTP mock for rate limits. Use the setup guide for the live Discord smoke test.

## Official references

- [Discord application command installation and interaction contexts](https://docs.discord.com/developers/interactions/application-commands)
- [Discord interaction responses and deadlines](https://docs.discord.com/developers/interactions/receiving-and-responding)
- [Discord Create DM endpoint](https://docs.discord.com/developers/resources/user#create-dm)
- [Discord user installation](https://docs.discord.com/developers/tutorials/developing-a-user-installable-app)
- [Discord API rate limits](https://docs.discord.com/developers/topics/rate-limits)
