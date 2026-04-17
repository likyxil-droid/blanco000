const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { ensureUser, adjustBalance, getBalance } = require('../../systems/userSystem');
const { logTransaction } = require('../../systems/transactionLog');
const { isAdmin } = require('../../systems/authSystem');
const { formatMoney } = require('../../systems/formatters');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('payout')
    .setDescription('[ADMIN] Add or remove money from a player')
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add money to a player\'s balance')
        .addUserOption(opt => opt.setName('player').setDescription('Player').setRequired(true))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to add').setRequired(true).setMinValue(1))
        .addStringOption(opt =>
          opt.setName('currency').setDescription('Which balance (default: cash)').setRequired(false)
            .addChoices({ name: '💵 Cash', value: 'cash' }, { name: '🏦 Bank', value: 'bank' })
        )
        .addStringOption(opt => opt.setName('reason').setDescription('Reason').setRequired(false))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove money from a player\'s balance')
        .addUserOption(opt => opt.setName('player').setDescription('Player').setRequired(true))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to remove').setRequired(true).setMinValue(1))
        .addStringOption(opt =>
          opt.setName('currency').setDescription('Which balance (default: cash)').setRequired(false)
            .addChoices({ name: '💵 Cash', value: 'cash' }, { name: '🏦 Bank', value: 'bank' })
        )
        .addStringOption(opt => opt.setName('reason').setDescription('Reason').setRequired(false))
    ),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ You do not have permission to use this command.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();
    const target = interaction.options.getUser('player');
    const amount = interaction.options.getInteger('amount');
    const currency = interaction.options.getString('currency') || 'cash';
    const reason = interaction.options.getString('reason') || (sub === 'add' ? 'Admin payout' : 'Admin deduction');
    const isAdd = sub === 'add';

    await ensureUser(target.id, target.username);

    try {
      await adjustBalance(target.id, currency, isAdd ? amount : -amount);
      await logTransaction({
        userId: target.id,
        actionType: isAdd ? 'payout' : 'admin_deduction',
        amount,
        currency,
        targetId: interaction.user.id,
        metadata: { reason, adminId: interaction.user.id, adminName: interaction.user.username },
      });

      const bal = await getBalance(target.id);
      const newBal = currency === 'bank' ? bal.bank : bal.cash;

      const embed = new EmbedBuilder()
        .setTitle(isAdd ? '💰 Money Added' : '💸 Money Removed')
        .setColor(isAdd ? 0x2ECC71 : 0xE74C3C)
        .addFields(
          { name: 'Player', value: target.username, inline: true },
          { name: isAdd ? 'Added' : 'Removed', value: formatMoney(amount), inline: true },
          { name: 'Account', value: currency, inline: true },
          { name: 'New Balance', value: formatMoney(newBal), inline: true },
          { name: 'Reason', value: reason }
        )
        .setFooter({ text: `By ${interaction.user.username}` })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (err) {
      await interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
    }
  },
};
