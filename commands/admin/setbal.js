const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { isAdmin } = require('../../systems/authSystem');
const { ensureUser, getBalance } = require('../../systems/userSystem');
const { logTransaction } = require('../../systems/transactionLog');
const { formatMoney, formatCrypto } = require('../../systems/formatters');
const pool = require('../../database/db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setbal')
    .setDescription('[ADMIN] Directly set a player\'s balance')
    .addUserOption(opt => opt.setName('player').setDescription('Player').setRequired(true))
    .addStringOption(opt =>
      opt.setName('currency')
        .setDescription('Which balance to set')
        .setRequired(true)
        .addChoices(
          { name: '💵 Cash', value: 'cash' },
          { name: '🏦 Bank', value: 'bank' },
          { name: '🔐 Crypto', value: 'crypto' }
        )
    )
    .addIntegerOption(opt => opt.setName('amount').setDescription('New balance amount').setRequired(true).setMinValue(0))
    .addStringOption(opt => opt.setName('reason').setDescription('Reason for correction').setRequired(false)),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const target = interaction.options.getUser('player');
    const currency = interaction.options.getString('currency');
    const newAmount = interaction.options.getInteger('amount');
    const reason = interaction.options.getString('reason') || 'Admin balance correction';

    await ensureUser(target.id, target.username);
    const before = await getBalance(target.id);
    const oldAmount = before[currency];

    await pool.query(
      `UPDATE users SET ${currency} = $1, updated_at = NOW() WHERE user_id = $2`,
      [newAmount, target.id]
    );

    await logTransaction({
      userId: target.id,
      actionType: 'admin_setbal',
      amount: newAmount,
      currency,
      targetId: interaction.user.id,
      metadata: { reason, oldAmount, newAmount, adminId: interaction.user.id },
    });

    const fmt = currency === 'crypto' ? formatCrypto : formatMoney;
    const embed = new EmbedBuilder()
      .setTitle('⚙️ Balance Corrected')
      .setColor(0x95A5A6)
      .addFields(
        { name: 'Player', value: target.username, inline: true },
        { name: 'Currency', value: currency, inline: true },
        { name: 'Before', value: fmt(oldAmount), inline: true },
        { name: 'After', value: fmt(newAmount), inline: true },
        { name: 'Reason', value: reason }
      )
      .setFooter({ text: `By ${interaction.user.username}` })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
