const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { ensureUser, getBalance } = require('../../systems/userSystem');
const { formatMoney, formatCrypto } = require('../../systems/formatters');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('bal')
    .setDescription('Check your account balances')
    .addUserOption(opt =>
      opt.setName('user').setDescription('Check another player\'s balance (admin only)').setRequired(false)
    ),

  async execute(interaction) {
    const caller = interaction.member;
    const targetUser = interaction.options.getUser('user');

    let userId, displayName;

    if (targetUser) {
      const { isAdmin } = require('../../systems/authSystem');
      if (!isAdmin(caller)) {
        return interaction.reply({ content: '❌ Only admins can check other players\' balances.', ephemeral: true });
      }
      userId = targetUser.id;
      displayName = targetUser.username;
    } else {
      userId = interaction.user.id;
      displayName = interaction.user.username;
    }

    await ensureUser(userId, displayName);
    const bal = await getBalance(userId);

    const embed = new EmbedBuilder()
      .setTitle(`💰 ${displayName}'s Accounts`)
      .setColor(0xF5C518)
      .addFields(
        { name: '💵 Cash', value: formatMoney(bal.cash), inline: true },
        { name: '🏦 Bank', value: formatMoney(bal.bank), inline: true },
        { name: '🔐 Crypto', value: formatMoney(bal.crypto), inline: true }
      )
      .setFooter({ text: 'Los Santos National Economy' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: targetUser ? false : true });
  },
};
