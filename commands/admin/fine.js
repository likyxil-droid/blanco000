const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { isAdmin } = require('../../systems/authSystem');
const { ensureUser, adjustBalance, getUser } = require('../../systems/userSystem');
const { addToStateFunds } = require('../../systems/stateBank');
const { logTransaction } = require('../../systems/transactionLog');
const { formatMoney } = require('../../systems/formatters');
const pool = require('../../database/db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('fine')
    .setDescription('[ADMIN] Issue a fine to a player')
    .addUserOption(opt => opt.setName('player').setDescription('Player to fine').setRequired(true))
    .addIntegerOption(opt => opt.setName('amount').setDescription('Fine amount').setRequired(true).setMinValue(1))
    .addStringOption(opt =>
      opt.setName('source')
        .setDescription('Deduct from which balance')
        .setRequired(false)
        .addChoices(
          { name: '💵 Cash', value: 'cash' },
          { name: '🏦 Bank', value: 'bank' }
        )
    )
    .addStringOption(opt => opt.setName('reason').setDescription('Reason for fine').setRequired(false)),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const target = interaction.options.getUser('player');
    const amount = interaction.options.getInteger('amount');
    const source = interaction.options.getString('source') || 'cash';
    const reason = interaction.options.getString('reason') || 'Fine issued by admin';

    // Defer immediately so Discord doesn't expire the interaction while we do DB work + DM
    await interaction.deferReply();

    await ensureUser(target.id, target.username);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await adjustBalance(target.id, source, -amount, client);
      await addToStateFunds(amount, 'fine', { reason, targetId: target.id, adminId: interaction.user.id }, client);
      await logTransaction({
        userId: target.id,
        actionType: 'fine',
        amount,
        currency: source,
        targetId: interaction.user.id,
        metadata: { reason, adminId: interaction.user.id, adminName: interaction.user.username },
      }, client);
      await client.query('COMMIT');

      const user = await getUser(target.id);
      const remaining = source === 'bank' ? user.bank : user.cash;

      // Reply first, then DM — order matters so interaction doesn't expire
      const embed = new EmbedBuilder()
        .setTitle('🚨 Fine Issued')
        .setColor(0xE74C3C)
        .addFields(
          { name: 'Player', value: target.username, inline: true },
          { name: 'Amount', value: formatMoney(amount), inline: true },
          { name: 'Deducted From', value: source, inline: true },
          { name: 'Remaining Balance', value: formatMoney(remaining), inline: true },
          { name: 'Reason', value: reason }
        )
        .setFooter({ text: `Issued by ${interaction.user.username}` })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // DM after replying — failure here won't break the command
      try {
        await target.send(
          `🚨 **Fine Notice — Los Santos Government**\n` +
          `You have been fined **${formatMoney(amount)}** from your ${source}.\n` +
          `**Reason:** ${reason}\n` +
          `*Issued by: ${interaction.user.username}*`
        );
      } catch { /* Player has DMs disabled — silently skip */ }

    } catch (err) {
      await client.query('ROLLBACK');
      await interaction.editReply({ content: `❌ ${err.message}` });
    } finally {
      client.release();
    }
  },
};