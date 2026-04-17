const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { ensureUser, transferBetweenUsers, getBalance } = require('../../systems/userSystem');
const { logTransaction } = require('../../systems/transactionLog');
const { formatMoney } = require('../../systems/formatters');

const DAILY_LIMIT = parseInt(process.env.TRANSFER_DAILY_LIMIT || '1000000');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('transfer')
    .setDescription('Send cash to another player')
    .addUserOption(opt =>
      opt.setName('player').setDescription('Player to send money to').setRequired(true)
    )
    .addIntegerOption(opt =>
      opt.setName('amount').setDescription('Amount to send').setRequired(true).setMinValue(1)
    ),

  async execute(interaction) {
    const senderId = interaction.user.id;
    const target = interaction.options.getUser('player');
    const amount = interaction.options.getInteger('amount');

    if (target.id === senderId) {
      return interaction.reply({ content: '❌ You cannot transfer money to yourself.', ephemeral: true });
    }
    if (target.bot) {
      return interaction.reply({ content: '❌ You cannot transfer money to a bot.', ephemeral: true });
    }
    if (amount > DAILY_LIMIT) {
      return interaction.reply({ content: `❌ Transfer limit is ${formatMoney(DAILY_LIMIT)} per transaction.`, ephemeral: true });
    }

    await ensureUser(senderId, interaction.user.username);
    await ensureUser(target.id, target.username);

    try {
      await transferBetweenUsers(senderId, target.id, amount);

      await logTransaction({
        userId: senderId,
        actionType: 'transfer_sent',
        amount,
        currency: 'cash',
        targetId: target.id,
        metadata: { to: target.username },
      });

      await logTransaction({
        userId: target.id,
        actionType: 'transfer_received',
        amount,
        currency: 'cash',
        targetId: senderId,
        metadata: { from: interaction.user.username },
      });

      const bal = await getBalance(senderId);
      const embed = new EmbedBuilder()
        .setTitle('💸 Transfer Successful')
        .setColor(0x2ECC71)
        .setDescription(`Sent **${formatMoney(amount)}** to **${target.username}**`)
        .addFields({ name: '💵 Your Cash', value: formatMoney(bal.cash) })
        .setTimestamp();

      await interaction.reply({ embeds: [embed], ephemeral: true });
    } catch (err) {
      await interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
    }
  },
};
