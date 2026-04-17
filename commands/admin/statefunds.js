const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { isPrivileged } = require('../../systems/authSystem');
const { getStateFunds, addToStateFunds, withdrawFromStateFunds } = require('../../systems/stateBank');
const { adjustBalance } = require('../../systems/userSystem');
const { formatMoney } = require('../../systems/formatters');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('statefunds')
    .setDescription('[ADMIN/DIRECTOR] Manage state bank funds')
    .addSubcommand(sub =>
      sub.setName('view').setDescription('View current state funds balance')
    )
    .addSubcommand(sub =>
      sub.setName('deposit')
        .setDescription('Manually deposit into state funds')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason').setRequired(false))
    )
    .addSubcommand(sub =>
      sub.setName('withdraw')
        .setDescription('Withdraw from state funds to a player')
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1))
        .addUserOption(opt => opt.setName('recipient').setDescription('Player to receive funds').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason').setRequired(false))
    ),

  async execute(interaction) {
    if (!isPrivileged(interaction.member)) {
      return interaction.reply({ content: '❌ Access denied. Admins and Directors only.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'view') {
      const balance = await getStateFunds();
      const embed = new EmbedBuilder()
        .setTitle('🏛️ State Funds')
        .setColor(0xC0392B)
        .addFields({ name: 'Current Balance', value: formatMoney(balance) })
        .setFooter({ text: 'Los Santos Government Treasury' })
        .setTimestamp();
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (sub === 'deposit') {
      const amount = interaction.options.getInteger('amount');
      const reason = interaction.options.getString('reason') || 'Manual admin deposit';
      await addToStateFunds(amount, 'manual', { reason, adminId: interaction.user.id });
      const balance = await getStateFunds();
      const embed = new EmbedBuilder()
        .setTitle('🏛️ Deposited to State Funds')
        .setColor(0x2ECC71)
        .addFields(
          { name: 'Deposited', value: formatMoney(amount), inline: true },
          { name: 'New Balance', value: formatMoney(balance), inline: true },
          { name: 'Reason', value: reason }
        )
        .setFooter({ text: `By ${interaction.user.username}` })
        .setTimestamp();
      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (sub === 'withdraw') {
      const amount = interaction.options.getInteger('amount');
      const recipient = interaction.options.getUser('recipient');
      const reason = interaction.options.getString('reason') || 'Admin withdrawal';

      try {
        const newBalance = await withdrawFromStateFunds(amount, interaction.user.id, reason);
        await adjustBalance(recipient.id, 'cash', amount);

        const embed = new EmbedBuilder()
          .setTitle('🏛️ State Funds Withdrawal')
          .setColor(0xE67E22)
          .addFields(
            { name: 'Amount', value: formatMoney(amount), inline: true },
            { name: 'Recipient', value: recipient.username, inline: true },
            { name: 'Remaining Balance', value: formatMoney(newBalance), inline: true },
            { name: 'Reason', value: reason }
          )
          .setFooter({ text: `By ${interaction.user.username}` })
          .setTimestamp();
        return interaction.reply({ embeds: [embed], ephemeral: true });
      } catch (err) {
        return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
      }
    }
  },
};
