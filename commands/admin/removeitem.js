const { SlashCommandBuilder } = require('discord.js');
const { isAdmin } = require('../../systems/authSystem');
const { removeItem } = require('../../systems/inventorySystem');
const { logTransaction } = require('../../systems/transactionLog');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('removeitem')
    .setDescription('[ADMIN] Remove an item from a player\'s inventory')
    .addUserOption(opt => opt.setName('player').setDescription('Player').setRequired(true))
    .addStringOption(opt => opt.setName('item').setDescription('Item name').setRequired(true))
    .addIntegerOption(opt => opt.setName('quantity').setDescription('Quantity (default 1)').setRequired(false).setMinValue(1)),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const target = interaction.options.getUser('player');
    const itemName = interaction.options.getString('item').toLowerCase().trim();
    const quantity = interaction.options.getInteger('quantity') || 1;

    try {
      await removeItem(target.id, itemName, quantity);
      await logTransaction({
        userId: target.id,
        actionType: 'item_removed',
        amount: 0,
        currency: 'cash',
        targetId: interaction.user.id,
        metadata: { itemName, quantity, adminId: interaction.user.id },
      });

      await interaction.reply({
        content: `✅ Removed **${quantity}x ${itemName}** from **${target.username}**.`,
        ephemeral: true,
      });
    } catch (err) {
      await interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
    }
  },
};
