const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const pool = require('../../database/db');
const { formatMoney, formatCrypto } = require('../../systems/formatters');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('richlist')
    .setDescription('View the wealthiest players in Los Santos')
    .addStringOption(opt =>
      opt.setName('sort')
        .setDescription('Sort by which balance (default: total)')
        .setRequired(false)
        .addChoices(
          { name: '💰 Total Wealth', value: 'total' },
          { name: '💵 Cash', value: 'cash' },
          { name: '🏦 Bank', value: 'bank' },
          { name: '🔐 Crypto', value: 'crypto' }
        )
    ),

  async execute(interaction) {
    const sort = interaction.options.getString('sort') || 'total';

    let orderClause;
    if (sort === 'total') orderClause = '(cash + bank + crypto) DESC';
    else orderClause = `${sort} DESC`;

    const result = await pool.query(`
      SELECT username, cash, bank, crypto, (cash + bank + crypto) as total
      FROM users
      ORDER BY ${orderClause}
      LIMIT 10
    `);

    if (result.rows.length === 0) {
      return interaction.reply({ content: 'No players found.', ephemeral: true });
    }

    const medals = ['🥇', '🥈', '🥉'];
    const sortLabels = { total: '💰 Total Wealth', cash: '💵 Cash', bank: '🏦 Bank', crypto: '🔐 Crypto' };

    const embed = new EmbedBuilder()
      .setTitle(`🏆 Los Santos Rich List — ${sortLabels[sort]}`)
      .setColor(0xF5C518)
      .setTimestamp();

    const lines = result.rows.map((row, i) => {
      const medal = medals[i] || `**${i + 1}.**`;
      const name = row.username || 'Unknown';

      if (sort === 'total') {
        return (
          `${medal} **${name}** — ${formatMoney(row.total)}\n` +
          `　💵 ${formatMoney(row.cash)}  🏦 ${formatMoney(row.bank)}  🔐 ${formatCrypto(row.crypto)}`
        );
      } else if (sort === 'crypto') {
        return `${medal} **${name}** — ${formatCrypto(row.crypto)}`;
      } else {
        return `${medal} **${name}** — ${formatMoney(row[sort])}`;
      }
    });

    embed.setDescription(lines.join('\n'));

    await interaction.reply({ embeds: [embed] });
  },
};
