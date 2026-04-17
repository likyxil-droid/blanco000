const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const pool = require('../../database/db');
const { ensureUser, adjustBalance } = require('../../systems/userSystem');
const { addItem } = require('../../systems/inventorySystem');
const { logTransaction } = require('../../systems/transactionLog');
const { formatMoney } = require('../../systems/formatters');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shop')
    .setDescription('Browse and buy from the server shop')
    .addSubcommand(sub =>
      sub.setName('browse')
        .setDescription('Browse items by category')
        .addStringOption(opt =>
          opt.setName('category')
            .setDescription('Category to browse')
            .setRequired(false)
            .addChoices(
              { name: '🚗 Vehicles', value: 'vehicles' },
              { name: '🔫 Weapons', value: 'weapons' },
              { name: '✈️ Planes', value: 'planes' }
            )
        )
    )
    .addSubcommand(sub =>
      sub.setName('buy')
        .setDescription('Purchase an item from the shop')
        .addIntegerOption(opt =>
          opt.setName('item_id').setDescription('Item ID from /shop browse').setRequired(true)
        )
    ),

  async execute(interaction) {
    const userId = interaction.user.id;
    await ensureUser(userId, interaction.user.username);
    const sub = interaction.options.getSubcommand();

    if (sub === 'browse') {
      const category = interaction.options.getString('category');
      const query = category
        ? 'SELECT * FROM shop_items WHERE category = $1 AND is_available = true ORDER BY price'
        : 'SELECT * FROM shop_items WHERE is_available = true ORDER BY category, price';
      const params = category ? [category] : [];

      const result = await pool.query(query, params);
      if (result.rows.length === 0) {
        return interaction.reply({ content: '🛒 No items available in this category.', ephemeral: true });
      }

      const grouped = {};
      for (const item of result.rows) {
        if (!grouped[item.category]) grouped[item.category] = [];
        grouped[item.category].push(item);
      }

      const categoryEmojis = { vehicles: '🚗', weapons: '🔫', planes: '✈️' };
      const embed = new EmbedBuilder()
        .setTitle('🏪 Los Santos Shop')
        .setColor(0xF39C12)
        .setFooter({ text: 'Use /shop buy <item_id> to purchase' });

      for (const [cat, items] of Object.entries(grouped)) {
        const lines = items.map(i => {
          const stockLabel = i.stock === null ? '' : i.stock === 0 ? ' ~~(Out of stock)~~' : ` (Stock: ${i.stock})`;
          const available = i.stock === null || i.stock > 0;
          return `\`[${i.id}]\` ${available ? '' : '~~'}**${i.name}**${available ? '' : '~~'} — ${formatMoney(i.price)}${stockLabel}`;
        }).join('\n');
        embed.addFields({ name: `${categoryEmojis[cat] || '📦'} ${cat.charAt(0).toUpperCase() + cat.slice(1)}`, value: lines });
      }

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (sub === 'buy') {
      const itemId = interaction.options.getInteger('item_id');
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        // Lock the row so concurrent purchases can't oversell
        const result = await client.query(
          'SELECT * FROM shop_items WHERE id = $1 AND is_available = true FOR UPDATE',
          [itemId]
        );

        if (result.rows.length === 0) {
          await client.query('ROLLBACK');
          return interaction.reply({ content: '❌ Item not found or unavailable.', ephemeral: true });
        }

        const item = result.rows[0];

        // Stock check
        if (item.stock !== null && item.stock <= 0) {
          await client.query('ROLLBACK');
          return interaction.reply({ content: `❌ **${item.name}** is out of stock.`, ephemeral: true });
        }

        await adjustBalance(userId, 'cash', -item.price, client);
        await addItem(userId, item.name, 1, client);

        // Deduct stock if limited
        if (item.stock !== null) {
          await client.query(
            'UPDATE shop_items SET stock = stock - 1, updated_at = NOW() WHERE id = $1',
            [itemId]
          );
        }

        await logTransaction({
          userId,
          actionType: 'shop_purchase',
          amount: item.price,
          currency: 'cash',
          metadata: { itemId: item.id, itemName: item.name, category: item.category },
        }, client);

        await client.query('COMMIT');

        const stockNote = item.stock !== null ? `\n📦 Stock remaining: **${item.stock - 1}**` : '';
        const embed = new EmbedBuilder()
          .setTitle('✅ Purchase Successful')
          .setColor(0x2ECC71)
          .setDescription(`You purchased **${item.name}** for ${formatMoney(item.price)}.${stockNote}`)
          .setTimestamp();

        await interaction.reply({ embeds: [embed], ephemeral: true });
      } catch (err) {
        await client.query('ROLLBACK');
        await interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
      } finally {
        client.release();
      }
    }
  },
};
