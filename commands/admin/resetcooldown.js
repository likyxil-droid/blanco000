const { SlashCommandBuilder } = require('discord.js');
const { isAdmin } = require('../../systems/authSystem');
const { ensureUser } = require('../../systems/userSystem');
const { logTransaction } = require('../../systems/transactionLog');
const pool = require('../../database/db');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('resetcooldown')
    .setDescription('[ADMIN] Reset a player\'s crypto conversion cooldown')
    .addUserOption(opt => opt.setName('player').setDescription('Player').setRequired(true))
    .addStringOption(opt => opt.setName('reason').setDescription('Reason').setRequired(false)),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const target = interaction.options.getUser('player');
    const reason = interaction.options.getString('reason') || 'Admin cooldown reset';

    await ensureUser(target.id, target.username);

    await pool.query(
      'UPDATE users SET last_crypto_conversion = NULL WHERE user_id = $1',
      [target.id]
    );

    await logTransaction({
      userId: target.id,
      actionType: 'cooldown_reset',
      amount: 0,
      currency: 'cash',
      targetId: interaction.user.id,
      metadata: { reason, adminId: interaction.user.id },
    });

    await interaction.reply({
      content: `✅ Crypto cooldown cleared for **${target.username}**. They can convert immediately.\n📝 Reason: ${reason}`,
      ephemeral: true,
    });
  },
};
