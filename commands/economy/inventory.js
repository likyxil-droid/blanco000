const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { ensureUser } = require('../../systems/userSystem');
const { getInventory } = require('../../systems/inventorySystem');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('inventory')
    .setDescription('View your inventory'),

  async execute(interaction) {
    const userId = interaction.user.id;
    await ensureUser(userId, interaction.user.username);

    const items = await getInventory(userId);

    const embed = new EmbedBuilder()
      .setTitle(`🎒 ${interaction.user.username}'s Inventory`)
      .setColor(0x3498DB)
      .setTimestamp();

    if (items.length === 0) {
      embed.setDescription('Your inventory is empty.');
    } else {
      const lines = items.map(i => `• **${i.item_name}** × ${i.quantity}`).join('\n');
      embed.setDescription(lines);
    }

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
