const { SlashCommandBuilder } = require('discord.js');
const { isAdmin } = require('../../systems/authSystem');
const { ensureUser } = require('../../systems/userSystem');
const { addItem } = require('../../systems/inventorySystem');
const { logTransaction } = require('../../systems/transactionLog');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('giveitem')
    .setDescription('[ADMIN] Give an item to a player')
    .addUserOption(opt => opt.setName('player').setDescription('Player').setRequired(true))
    .addStringOption(opt => opt.setName('item').setDescription('Item name (e.g. ledger)').setRequired(true))
    .addIntegerOption(opt => opt.setName('quantity').setDescription('Quantity (default 1)').setRequired(false).setMinValue(1)),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const target = interaction.options.getUser('player');
    const itemName = interaction.options.getString('item').toLowerCase();
    const quantity = interaction.options.getInteger('quantity') || 1;

    await ensureUser(target.id, target.username);
    await addItem(target.id, itemName, quantity);
    await logTransaction({
      userId: target.id,
      actionType: 'item_given',
      amount: 0,
      currency: 'cash',
      targetId: interaction.user.id,
      metadata: { itemName, quantity, adminId: interaction.user.id },
    });

    await interaction.reply({
      content: `✅ Gave **${quantity}x ${itemName}** to **${target.username}**.`,
      ephemeral: true,
    });
  },
};
