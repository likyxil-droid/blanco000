const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { ensureUser, internalTransfer, getBalance } = require('../../systems/userSystem');
const { logTransaction } = require('../../systems/transactionLog');
const { formatMoney } = require('../../systems/formatters');

const depositData = new SlashCommandBuilder()
  .setName('deposit')
  .setDescription('Deposit cash into your bank account')
  .addIntegerOption(opt =>
    opt.setName('amount').setDescription('Amount to deposit').setRequired(true).setMinValue(1)
  );

const withdrawData = new SlashCommandBuilder()
  .setName('withdraw')
  .setDescription('Withdraw cash from your bank account')
  .addIntegerOption(opt =>
    opt.setName('amount').setDescription('Amount to withdraw').setRequired(true).setMinValue(1)
  );

async function handleBankOp(interaction, direction) {
  const userId = interaction.user.id;
  const amount = interaction.options.getInteger('amount');
  await ensureUser(userId, interaction.user.username);

  try {
    if (direction === 'deposit') {
      await internalTransfer(userId, 'cash', 'bank', amount);
    } else {
      await internalTransfer(userId, 'bank', 'cash', amount);
    }

    await logTransaction({
      userId,
      actionType: direction === 'deposit' ? 'bank_deposit' : 'bank_withdraw',
      amount,
      currency: 'cash',
    });

    const bal = await getBalance(userId);
    const embed = new EmbedBuilder()
      .setTitle(direction === 'deposit' ? '🏦 Deposit Successful' : '💵 Withdrawal Successful')
      .setColor(0x2ECC71)
      .setDescription(`${direction === 'deposit' ? 'Deposited' : 'Withdrew'} **${formatMoney(amount)}**`)
      .addFields(
        { name: '💵 Cash', value: formatMoney(bal.cash), inline: true },
        { name: '🏦 Bank', value: formatMoney(bal.bank), inline: true }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  } catch (err) {
    await interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
  }
}

module.exports = [
  {
    data: depositData,
    execute: (i) => handleBankOp(i, 'deposit'),
  },
  {
    data: withdrawData,
    execute: (i) => handleBankOp(i, 'withdraw'),
  },
];
