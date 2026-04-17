const { Client, GatewayIntentBits, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { startTaxScheduler } = require('./systems/taxSystem');
const { applyRateLimit } = require('./systems/rateLimiter');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
  ],
});

client.commands = new Collection();

// Load all commands recursively
function loadCommands(dir) {
  const files = fs.readdirSync(dir, { withFileTypes: true });
  for (const file of files) {
    const fullPath = path.join(dir, file.name);
    if (file.isDirectory()) {
      loadCommands(fullPath);
    } else if (file.name.endsWith('.js')) {
      const mod = require(fullPath);
      const exports = Array.isArray(mod) ? mod : [mod];
      for (const cmd of exports) {
        if (cmd.data && cmd.execute) {
          client.commands.set(cmd.data.name, cmd);
          console.log(`  Loaded command: /${cmd.data.name}`);
        }
      }
    }
  }
}

loadCommands(path.join(__dirname, 'commands'));

client.once('ready', () => {
  console.log(`\n✅ Bot online as ${client.user.tag}`);
  console.log(`   Loaded ${client.commands.size} commands`);
  startTaxScheduler(client);
  console.log('   Tax scheduler started\n');
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  try {
    if (await applyRateLimit(interaction)) return;
    await command.execute(interaction);
  } catch (err) {
    console.error(`Error in /${interaction.commandName}:`, err);
    const errorMsg = { content: '❌ An error occurred. Please try again.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(errorMsg).catch(() => {});
    } else {
      await interaction.reply(errorMsg).catch(() => {});
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
