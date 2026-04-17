const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { ensureUser } = require('../../systems/userSystem');
const {
  createListing, getListings, buyListing, cancelListing,
} = require('../../systems/marketplaceSystem');
const { formatMoney } = require('../../systems/formatters');
const pool = require('../../database/db');

const TAX_RATE = parseFloat(process.env.MARKETPLACE_TAX_RATE || '0.05');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('market')
    .setDescription('Player marketplace')
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('List an item for sale')
        .addStringOption(opt => opt.setName('item').setDescription('Item name').setRequired(true))
        .addIntegerOption(opt => opt.setName('price').setDescription('Price in cash').setRequired(true).setMinValue(1))
        .addIntegerOption(opt => opt.setName('quantity').setDescription('Quantity (default 1)').setRequired(false).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('browse')
        .setDescription('Browse marketplace listings')
        .addStringOption(opt => opt.setName('search').setDescription('Search by item name').setRequired(false))
        .addIntegerOption(opt => opt.setName('page').setDescription('Page number').setRequired(false).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('buy')
        .setDescription('Buy a marketplace listing')
        .addIntegerOption(opt => opt.setName('listing_id').setDescription('Listing ID').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('cancel')
        .setDescription('Cancel your listing')
        .addIntegerOption(opt => opt.setName('listing_id').setDescription('Listing ID to cancel').setRequired(true).setMinValue(1))
    ),

  async execute(interaction) {
    const userId = interaction.user.id;
    await ensureUser(userId, interaction.user.username);
    const sub = interaction.options.getSubcommand();

    if (sub === 'list') {
      const itemName = interaction.options.getString('item');
      const price = interaction.options.getInteger('price');
      const quantity = interaction.options.getInteger('quantity') || 1;

      try {
        const listing = await createListing(userId, itemName, price, quantity);
        const embed = new EmbedBuilder()
          .setTitle('📋 Listing Created')
          .setColor(0x2ECC71)
          .addFields(
            { name: 'Item', value: itemName, inline: true },
            { name: 'Price', value: formatMoney(price), inline: true },
            { name: 'Quantity', value: `${quantity}`, inline: true },
            { name: 'Listing ID', value: `#${listing.id}`, inline: true }
          )
          .setFooter({ text: `${(TAX_RATE * 100).toFixed(0)}% marketplace tax applies to sales` })
          .setTimestamp();
        await interaction.reply({ embeds: [embed], ephemeral: true });
      } catch (err) {
        await interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
      }
    }

    if (sub === 'browse') {
      const page = interaction.options.getInteger('page') || 1;
      const search = interaction.options.getString('search') || null;
      const listings = await getListings(page, 10, search);

      if (listings.length === 0) {
        return interaction.reply({ content: '🛒 No active listings found.', ephemeral: true });
      }

      const embed = new EmbedBuilder()
        .setTitle(search ? `🔍 Marketplace: "${search}"` : '🏪 Player Marketplace')
        .setColor(0xF39C12)
        .setFooter({ text: `Page ${page} • ${(TAX_RATE * 100).toFixed(0)}% tax on purchases • /market buy <id>` })
        .setTimestamp();

      for (const l of listings) {
        embed.addFields({
          name: `[#${l.id}] ${l.item_name} × ${l.quantity}`,
          value: `${formatMoney(l.price)} — Seller: **${l.seller_name}**`,
        });
      }

      await interaction.reply({ embeds: [embed], ephemeral: false });
    }

    if (sub === 'buy') {
      const listingId = interaction.options.getInteger('listing_id');
      try {
        const { item, tax, sellerReceives } = await buyListing(userId, listingId, TAX_RATE);
        const embed = new EmbedBuilder()
          .setTitle('✅ Purchase Complete')
          .setColor(0x2ECC71)
          .addFields(
            { name: 'Item', value: item.item_name, inline: true },
            { name: 'Paid', value: formatMoney(item.price), inline: true },
            { name: 'Tax Deducted', value: formatMoney(tax), inline: true }
          )
          .setTimestamp();
        await interaction.reply({ embeds: [embed], ephemeral: true });
      } catch (err) {
        await interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
      }
    }

    if (sub === 'cancel') {
      const listingId = interaction.options.getInteger('listing_id');
      try {
        const listing = await cancelListing(userId, listingId);
        await interaction.reply({ content: `✅ Listing **#${listing.id}** (${listing.item_name}) cancelled.`, ephemeral: true });
      } catch (err) {
        await interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
      }
    }
  },
};
