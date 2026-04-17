const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { ensureUser, getUser } = require('../../systems/userSystem');
const { formatMoney, formatCrypto } = require('../../systems/formatters');
const { getCooldownStatus, formatCooldown } = require('../../systems/cryptoSystem');
const pool = require('../../database/db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('View your personal economy statistics'),

  async execute(interaction) {
    const userId = interaction.user.id;
    await ensureUser(userId, interaction.user.username);

    const user = await getUser(userId);

    // Transaction stats
    const txStats = await pool.query(`
      SELECT
        COUNT(*)                                          AS total_tx,
        COALESCE(SUM(CASE WHEN action_type = 'payout'              THEN amount ELSE 0 END), 0) AS total_received,
        COALESCE(SUM(CASE WHEN action_type = 'transfer_sent'       THEN amount ELSE 0 END), 0) AS total_sent,
        COALESCE(SUM(CASE WHEN action_type = 'shop_purchase'       THEN amount ELSE 0 END), 0) AS total_shop_spent,
        COALESCE(SUM(CASE WHEN action_type = 'marketplace_purchase' THEN amount ELSE 0 END), 0) AS total_market_spent,
        COALESCE(SUM(CASE WHEN action_type = 'marketplace_sale'    THEN amount ELSE 0 END), 0) AS total_market_earned,
        COALESCE(SUM(CASE WHEN action_type = 'tax_deduction'       THEN amount ELSE 0 END), 0) AS total_taxed,
        COALESCE(SUM(CASE WHEN action_type = 'fine'                THEN amount ELSE 0 END), 0) AS total_fined,
        COALESCE(SUM(CASE WHEN action_type IN ('crypto_convert_in','crypto_convert_out') THEN amount ELSE 0 END), 0) AS total_crypto_volume
      FROM transactions
      WHERE user_id = $1
    `, [userId]);

    const s = txStats.rows[0];
    const total = BigInt(user.cash) + BigInt(user.bank) + BigInt(user.crypto);

    // Inventory count
    const invResult = await pool.query(
      'SELECT COALESCE(SUM(quantity), 0) as item_count FROM inventory WHERE user_id = $1',
      [userId]
    );
    const itemCount = invResult.rows[0].item_count;

    // Crypto cooldown
    const { onCooldown, remainingMs } = await getCooldownStatus(userId);
    const cooldownStr = onCooldown ? `⏳ ${formatCooldown(remainingMs)}` : '✅ Ready';

    // Account age
    const createdAt = new Date(user.created_at);
    const daysSince = Math.floor((Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24));

    const embed = new EmbedBuilder()
      .setTitle(`📊 ${interaction.user.username}'s Stats`)
      .setColor(0x9B59B6)
      .addFields(
        // Balances
        { name: '💵 Cash', value: formatMoney(user.cash), inline: true },
        { name: '🏦 Bank', value: formatMoney(user.bank), inline: true },
        { name: '🔐 Crypto', value: formatCrypto(user.crypto), inline: true },
        { name: '💰 Total Wealth', value: formatMoney(total.toString()), inline: true },
        { name: '🎒 Items Owned', value: `${itemCount}`, inline: true },
        { name: '🔐 Crypto Cooldown', value: cooldownStr, inline: true },
        // Activity
        { name: '📋 Total Transactions', value: `${s.total_tx}`, inline: true },
        { name: '📅 Account Age', value: `${daysSince} day${daysSince !== 1 ? 's' : ''}`, inline: true },
        { name: '\u200B', value: '\u200B', inline: true },
        // Financial history
        { name: '📥 Total Received (payouts)', value: formatMoney(s.total_received), inline: true },
        { name: '📤 Total Sent (transfers)', value: formatMoney(s.total_sent), inline: true },
        { name: '🛒 Spent in Shop', value: formatMoney(s.total_shop_spent), inline: true },
        { name: '🏪 Marketplace Earned', value: formatMoney(s.total_market_earned), inline: true },
        { name: '🏪 Marketplace Spent', value: formatMoney(s.total_market_spent), inline: true },
        { name: '🔐 Crypto Volume', value: formatMoney(s.total_crypto_volume), inline: true },
        { name: '🏛️ Total Taxed', value: formatMoney(s.total_taxed), inline: true },
        { name: '🚨 Total Fined', value: formatMoney(s.total_fined), inline: true },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
