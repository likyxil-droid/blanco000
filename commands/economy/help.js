const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const COMMANDS = [
  {
    category: '💰 Economy',
    commands: [
      { name: '/bal', desc: 'View your cash, bank, and crypto balances' },
      { name: '/deposit <amount>', desc: 'Move cash into your bank account' },
      { name: '/withdraw <amount>', desc: 'Move bank funds to cash' },
      { name: '/transfer <player> <amount>', desc: 'Send cash to another player' },
      { name: '/inventory', desc: 'View your item inventory' },
      { name: '/richlist', desc: 'See the wealthiest players in Los Santos' },
      { name: '/stats', desc: 'View your personal economy stats' },
    ],
  },
  {
    category: '🔐 Crypto',
    commands: [
      { name: '/crypto buy <amount>', desc: 'Convert cash → crypto (requires Ledger, 4h cooldown)' },
      { name: '/crypto sell <amount>', desc: 'Convert crypto → cash (requires Ledger, 4h cooldown)' },
      { name: '/crypto status', desc: 'Check your crypto conversion cooldown' },
    ],
  },
  {
    category: '🏪 Shop',
    commands: [
      { name: '/shop browse [category]', desc: 'Browse vehicles, weapons, and planes' },
      { name: '/shop buy <item_id>', desc: 'Purchase an item from the shop' },
    ],
  },
  {
    category: '🛒 Marketplace',
    commands: [
      { name: '/market list <item> <price>', desc: 'List one of your items for sale' },
      { name: '/market browse [search]', desc: 'Browse player listings' },
      { name: '/market buy <listing_id>', desc: 'Buy a player listing' },
      { name: '/market cancel <listing_id>', desc: 'Cancel your listing and get item back' },
    ],
  },
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('View all available commands'),

  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setTitle('📖 Los Santos Economy — Command Guide')
      .setColor(0x3498DB)
      .setDescription('All player commands for the GTA RP economy system.')
      .setFooter({ text: 'Crypto requires a Ledger item. Fees apply to all crypto conversions.' })
      .setTimestamp();

    for (const section of COMMANDS) {
      const lines = section.commands.map(c => `\`${c.name}\` — ${c.desc}`).join('\n');
      embed.addFields({ name: section.category, value: lines });
    }

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
