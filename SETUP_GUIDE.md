# Set up your Discord animation bot on Windows

## 1. Extract and install

1. Right-click the ZIP and select **Extract All**. Open the extracted folder containing `install.bat`.
2. Install [Node.js 24 LTS](https://nodejs.org/en/download), version 24.17 or later in the 24.x series. Open a new terminal after installation.
3. Double-click `install.bat`. It installs the locked dependencies and creates `.env` from the example on the first run. If you prefer Command Prompt, open it in this folder and run `install.bat`.

## 2. Create your Discord application

1. Open the [Discord Developer Portal](https://discord.com/developers/applications), choose **New Application**, and give it a personal name.
2. Under **General Information**, copy **Application ID**. This is `CLIENT_ID`.
3. Under **Bot**, choose **Reset Token** if necessary and copy the bot token. This is `DISCORD_TOKEN`. Keep it private. If it is exposed, reset it and replace it in your local file. Leave privileged Gateway intents off.
4. In Discord, open **User Settings → Advanced** and switch on **Developer Mode**. Right-click your own username or profile and select **Copy User ID**. This is `OWNER_ID`.
5. Open the project's `.env` in Notepad and fill in all three values. Save it as `.env`, with no `.txt` suffix. Show file extensions in Explorer if you are unsure.

```dotenv
DISCORD_TOKEN=paste_your_bot_token_here
CLIENT_ID=paste_your_application_id_here
OWNER_ID=paste_your_discord_user_id_here
```

## 3. Configure and install the app

Open **Installation** in the Developer Portal and enable **User Install** and **Guild Install**. The included global command definitions use both contexts. Set **Install Link** to **Discord Provided Link** and set the default scopes.

| Installation type | Scopes | Use |
| --- | --- | --- |
| User Install | `applications.commands` | Lets you and the recipient install the app to an account and use commands in supported private chats. |
| Guild Install | `applications.commands`, `bot` | Puts the bot in a server. A private test server shared with the recipient is a practical place to select the user and test DM eligibility. |

Leave the Guild Install bot permissions empty. The app uses interaction responses and bot DMs and requires no Administrator permissions. Leave **Interactions Endpoint URL** blank in **General Information** because the bot receives interactions through the Gateway.

Save the settings. Open the install link and choose **Add to My Apps** for your own account. If you plan to test guild commands or direct DM delivery from a shared server, open the link again and choose **Add to Server**. Use a server where you already have permission to install apps.

## 4. Register, start and test

Open Command Prompt in the extracted project folder. Run:

```bat
npm run register
npm test
start.bat
```

Registration writes the seven global commands for this Discord application and replaces its current global command list. Use a new app dedicated to this project. Re-run registration after changing command definitions. Leave the bot running while using Discord.

1. Wait for the terminal to say **Online as …**. In Discord, open the app's DM, another supported chat if you installed it to your account, or your test server. Run **/templates** to verify that the commands work.
2. Run **/create**. Choose **Animated Heart**, enter a title and a short message, and submit. Use **Play preview** to test the color and reveal buttons. Use **/my-messages** to copy the saved design ID.
3. Run **/send**. Enter the design ID and use Discord's recipient picker. The picker depends on the current chat. Use the shared test server if the intended user is unavailable in the current private chat.
4. Check the username, numeric ID and message on the private confirmation. **Play preview** lets you review the complete experience. Select **Confirm and send DM** only when you want the bot to deliver it. The recipient opens the bot's DM and uses the buttons within Discord.
5. To test the voluntary route, run **/send** again and select **Create private code**. Copy the two lines into your conversation yourself. The recipient opens the app link, selects **Add to My Apps**, then enters **/receive** and pastes the code into the Discord command's **code** field. A DM with you or another supported chat can be used. The interactive reply is visible to the recipient alone.
6. For a restart smoke test, stop the bot with Ctrl+C, restart it, and have the recipient use a button on an existing bot DM. For an authorization check, a different account can try opening the private claim code and should see an access error.

## 5. Customize your design

In **Theme | #RRGGBB | emoji**, enter a theme alone or use values such as:

```text
romantic | #D887A8 | 🌷
mysterious | #8877BB | 🌙
funny | #E6AE68 | ✨
friendly | | 🍀
```

Leave optional fields empty to use defaults. For heart designs, picking a heart color changes the GIF and accent. Button labels can be customized with one `action=Label` per line. Available actions are `reveal`, `open`, `start`, `skip`, `replay`, `next`, `back`, `reset`, `happy`, `sad`, `excited` and `surprise`. Each design shows the controls relevant to its effect. For example:

```text
open=Untie the ribbon
replay=One more time
```

### Add your own story

Pick **Interactive Story**, then paste a JSON array in the last field. Leave it blank to try the sample story. The main message becomes the introduction. Number scenes from 1 in choice destinations. Scenes without choices go to the next scene in a linear sequence. A scene reached by a choice can end the branch or offer more choices. Back follows the path the reader took. Each scene can have an optional `emoji` and an `image` with a direct HTTPS image or GIF URL. The editor accepts up to 12 scenes, four choices per scene, and 4,000 characters of JSON.

```json
[
  {
    "title": "An evening walk",
    "text": "Pick a path.",
    "emoji": "🌙",
    "choices": [
      { "label": "Follow the lights", "to": 2 },
      { "label": "Find the music", "to": 3 }
    ]
  },
  { "title": "The garden", "text": "I saved the best seat for you.", "emoji": "✨" },
  { "title": "The porch", "text": "I made a playlist for us.", "emoji": "🎵" }
]
```

### Add your own reveal buttons

Pick **Custom Message Creator**, then pick an effect. Paste up to three button objects in the last field. Each button label can have up to 60 characters and its hidden text up to 700.

```json
[
  { "label": "One more thing", "text": "Thanks for always making me laugh." },
  { "label": "A tiny secret", "text": "I saved you a slice." }
]
```

For a custom design using the story effect, put both arrays inside an object, using the keys `scenes` and `buttons`. Either key can be omitted to use its defaults.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| `node` or `npm` is missing | Reopen Command Prompt after installing Node. Check `node -v` for Node 24.17 or newer in the 24.x series. |
| Registration fails | Check the token and Application ID, and save both installation contexts. Use the token and ID from the same app. |
| Slash commands are missing | Check that registration succeeded and that you installed the app in the correct context. Restart Discord or wait briefly for global command propagation. |
| Discord says the command is unavailable in a chat | Try the app DM, your shared test server, or a chat where your user-installed app is available. Server restrictions may disable external app commands. |
| An owner-only command rejects you | Copy your personal user ID again, update `.env` and restart the bot. |
| Discord blocked the DM | The bot cannot freely DM arbitrary accounts. Shared-server access, privacy settings, blocks and Discord restrictions can affect delivery. Use the private code shown after a failed delivery, or select **Create private code** before attempting a DM. |
| Discord did not confirm delivery | Ask whether the first message arrived before sending again. The bot does not automatically repeat the send. |
| The code will not open | Check the characters, the Discord account selected at send time, the seven-day expiry, and whether the app is installed to the recipient’s account. If an ephemeral message closed, the recipient can run the command again while the code is valid. |
| A button fails or the animation freezes | Check that the bot is online and the terminal shows no Gateway errors. On a stale message use the currently displayed controls, or reopen the claim. Discord’s animation and accessibility settings may make GIFs appear static. |
