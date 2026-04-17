const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { ensureUser } = require('../../systems/userSystem');
const { cashToCrypto, cryptoToCash, getCooldownStatus, formatCooldown } = require('../../systems/cryptoSystem');
const { formatMoney, formatCrypto } = require('../../systems/formatters');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('crypto')
    .setDescription('Convert between cash and crypto')
    .addSubcommand(sub =>
      sub.setName('buy')
        .setDescription('Convert cash to crypto')
        .addIntegerOption(opt =>
          opt.setName('amount').setDescription('Cash amount to convert').setRequired(true).setMinValue(1)
        )
    )
    .addSubcommand(sub =>
      sub.setName('sell')
        .setDescription('Convert crypto back to cash')
        .addIntegerOption(opt =>
          opt.setName('amount').setDescription('Crypto amount to convert').setRequired(true).setMinValue(1)
        )
    )
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('Check your crypto cooldown status')
    ),

  async execute(interaction) {
    const userId = interaction.user.id;
    await ensureUser(userId, interaction.user.username);
    const sub = interaction.options.getSubcommand();

    if (sub === 'status') {
      const { onCooldown, remainingMs } = await getCooldownStatus(userId);
      if (onCooldown) {
        return interaction.reply({
          content: `⏳ Crypto conversion cooldown: **${formatCooldown(remainingMs)}** remaining.`,
          ephemeral: true,
        });
      }
      return interaction.reply({ content: '✅ You can convert crypto right now!', ephemeral: true });
    }

    const amount = interaction.options.getInteger('amount');
    const feeRate = amount < 250_000 ? 0.15 : 0.30;
    const fee = Math.floor(amount * feeRate);
    const feeNote = amount < 250_000 ? '15% (under $250,000)' : '30% ($250,000+)';

    const isBuy = sub === 'buy';
    const net = amount - fee;

    // Show confirmation embed with buttons
    const confirmEmbed = new EmbedBuilder()
      .setTitle(`⚠️ Confirm Crypto ${isBuy ? 'Purchase' : 'Sale'}`)
      .setColor(0xF39C12)
      .addFields(
        { name: isBuy ? '💵 Cash Spent' : '🔐 Crypto Sold', value: isBuy ? formatMoney(amount) : formatCrypto(amount), inline: true },
        { name: isBuy ? '🔐 Crypto Received' : '💵 Cash Received', value: isBuy ? formatCrypto(net) : formatMoney(net), inline: true },
        { name: '🏛️ Fee', value: `${formatMoney(fee)} (${feeNote})`, inline: false },
        { name: '⏱️ Cooldown', value: 'A **4-hour cooldown** will start after this conversion.', inline: false }
      )
      .setFooter({ text: 'This action cannot be undone. You have 30 seconds to confirm.' });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`crypto_confirm_${sub}_${amount}_${userId}`)
        .setLabel('Confirm')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`crypto_cancel_${userId}`)
        .setLabel('Cancel')
        .setStyle(ButtonStyle.Danger)
    );

    await interaction.reply({ embeds: [confirmEmbed], components: [row], ephemeral: true });

    // Wait for button response
    const filter = i => i.user.id === userId && (
      i.customId.startsWith(`crypto_confirm_${sub}_${amount}_${userId}`) ||
      i.customId === `crypto_cancel_${userId}`
    );

    try {
      const btnInteraction = await interaction.channel.awaitMessageComponent({ filter, time: 30_000 });

      if (btnInteraction.customId === `crypto_cancel_${userId}`) {
        return btnInteraction.update({ content: '❌ Conversion cancelled.', embeds: [], components: [] });
      }

      // Execute conversion
      try {
        if (isBuy) {
          const { cryptoReceived, fee: actualFee } = await cashToCrypto(userId, amount);
          const resultEmbed = new EmbedBuilder()
            .setTitle('🔐 Crypto Purchase Complete')
            .setColor(0x9B59B6)
            .addFields(
              { name: '💵 Cash Spent', value: formatMoney(amount), inline: true },
              { name: '🔐 Crypto Received', value: formatCrypto(cryptoReceived), inline: true },
              { name: '🏛️ Fee Paid', value: formatMoney(actualFee), inline: true }
            )
            .setFooter({ text: '4-hour cooldown is now active' })
            .setTimestamp();
          await btnInteraction.update({ embeds: [resultEmbed], components: [] });
        } else {
          const { cashReceived, fee: actualFee } = await cryptoToCash(userId, amount);
          const resultEmbed = new EmbedBuilder()
            .setTitle('💵 Crypto Sale Complete')
            .setColor(0xE67E22)
            .addFields(
              { name: '🔐 Crypto Sold', value: formatCrypto(amount), inline: true },
              { name: '💵 Cash Received', value: formatMoney(cashReceived), inline: true },
              { name: '🏛️ Fee Paid', value: formatMoney(actualFee), inline: true }
            )
            .setFooter({ text: '4-hour cooldown is now active' })
            .setTimestamp();
          await btnInteraction.update({ embeds: [resultEmbed], components: [] });
        }
      } catch (err) {
        await btnInteraction.update({ content: `❌ ${err.message}`, embeds: [], components: [] });
      }
    } catch {
      // Timed out
      await interaction.editReply({ content: '⏰ Confirmation timed out. Conversion cancelled.', embeds: [], components: [] });
    }
  },
};
