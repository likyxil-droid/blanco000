const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { isAdmin } = require('../../systems/authSystem');
const { getTransactionHistory, getRecentTransactions } = require('../../systems/transactionLog');
const { formatMoney } = require('../../systems/formatters');

function truncate(str, n) {
  return str && str.length > n ? str.slice(0, n) + '…' : str;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('logs')
    .setDescription('[ADMIN] View transaction logs')
    .addSubcommand(sub =>
      sub.setName('player')
        .setDescription('View a player\'s transaction history')
        .addUserOption(opt => opt.setName('player').setDescription('Player').setRequired(true))
        .addIntegerOption(opt => opt.setName('limit').setDescription('Number of entries (default 10)').setRequired(false).setMinValue(1).setMaxValue(50))
    )
    .addSubcommand(sub =>
      sub.setName('recent')
        .setDescription('View recent server-wide transactions')
        .addIntegerOption(opt => opt.setName('limit').setDescription('Number of entries (default 20)').setRequired(false).setMinValue(1).setMaxValue(50))
    ),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'player') {
      const target = interaction.options.getUser('player');
      const limit = interaction.options.getInteger('limit') || 10;
      const logs = await getTransactionHistory(target.id, limit);

      if (logs.length === 0) return interaction.reply({ content: 'No transactions found for that player.', ephemeral: true });

      const embed = new EmbedBuilder()
        .setTitle(`📒 Transactions: ${target.username}`)
        .setColor(0x3498DB)
        .setTimestamp();

      for (const l of logs) {
        const ts = new Date(l.timestamp).toLocaleString('en-GB');
        const meta = l.metadata && Object.keys(l.metadata).length
          ? Object.entries(l.metadata)
              .filter(([k]) => !['adminId'].includes(k)) // hide internal fields
              .map(([k, v]) => `${k}: ${v}`)
              .join(' | ')
          : null;

        embed.addFields({
          name: `${l.action_type} — ${formatMoney(l.amount)} (${l.currency})`,
          value: [
            ts,
            l.target_id ? `Target: ${l.target_id}` : null,
            meta ? `ℹ️ ${meta}` : null,
          ].filter(Boolean).join('\n'),
        });
      }

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (sub === 'recent') {
      const limit = interaction.options.getInteger('limit') || 20;
      const logs = await getRecentTransactions(limit);

      if (logs.length === 0) return interaction.reply({ content: 'No transactions found.', ephemeral: true });

      const embed = new EmbedBuilder()
        .setTitle('📒 Recent Transactions')
        .setColor(0x9B59B6)
        .setTimestamp();

      for (const l of logs) {
        const ts = new Date(l.timestamp).toLocaleString('en-GB');
        embed.addFields({
          name: `${l.username || l.user_id} — ${l.action_type}`,
          value: `${formatMoney(l.amount)} (${l.currency}) at ${ts}`,
        });
      }

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
