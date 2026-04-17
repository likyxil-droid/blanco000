const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { isAdmin } = require('../../systems/authSystem');
const pool = require('../../database/db');
const { formatMoney } = require('../../systems/formatters');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shopmanage')
    .setDescription('[ADMIN] Manage shop items')
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add an item to the shop')
        .addStringOption(opt => opt.setName('name').setDescription('Item name').setRequired(true))
        .addStringOption(opt =>
          opt.setName('category')
            .setDescription('Category')
            .setRequired(true)
            .addChoices(
              { name: '🚗 Vehicles', value: 'vehicles' },
              { name: '🔫 Weapons', value: 'weapons' },
              { name: '✈️ Planes', value: 'planes' }
            )
        )
        .addIntegerOption(opt => opt.setName('price').setDescription('Price').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('description').setDescription('Optional description').setRequired(false))
        .addIntegerOption(opt => opt.setName('stock').setDescription('Limited stock quantity (leave blank for unlimited)').setRequired(false).setMinValue(0))
    )
    .addSubcommand(sub =>
      sub.setName('setprice')
        .setDescription('Update the price of an item')
        .addIntegerOption(opt => opt.setName('item_id').setDescription('Item ID').setRequired(true))
        .addIntegerOption(opt => opt.setName('price').setDescription('New price').setRequired(true).setMinValue(1))
    )
    .addSubcommand(sub =>
      sub.setName('setstock')
        .setDescription('Set or remove stock limit on an item')
        .addIntegerOption(opt => opt.setName('item_id').setDescription('Item ID').setRequired(true))
        .addIntegerOption(opt => opt.setName('stock').setDescription('New stock amount (0 = out of stock, -1 = unlimited)').setRequired(true).setMinValue(-1))
    )
    .addSubcommand(sub =>
      sub.setName('toggle')
        .setDescription('Enable or disable an item')
        .addIntegerOption(opt => opt.setName('item_id').setDescription('Item ID').setRequired(true))
        .addBooleanOption(opt => opt.setName('available').setDescription('Available?').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove an item from the shop')
        .addIntegerOption(opt => opt.setName('item_id').setDescription('Item ID').setRequired(true))
    ),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'add') {
      const name = interaction.options.getString('name');
      const category = interaction.options.getString('category');
      const price = interaction.options.getInteger('price');
      const description = interaction.options.getString('description') || null;
      const stock = interaction.options.getInteger('stock') ?? null; // null = unlimited

      try {
        const result = await pool.query(
          'INSERT INTO shop_items (name, category, price, description, stock) VALUES ($1, $2, $3, $4, $5) RETURNING *',
          [name, category, price, description, stock]
        );
        const stockLabel = stock === null ? 'unlimited stock' : `stock: ${stock}`;
        return interaction.reply({
          content: `✅ Added **${name}** (ID: ${result.rows[0].id}) to **${category}** for ${formatMoney(price)} — ${stockLabel}.`,
          ephemeral: true,
        });
      } catch (err) {
        return interaction.reply({ content: `❌ ${err.message}`, ephemeral: true });
      }
    }

    if (sub === 'setprice') {
      const id = interaction.options.getInteger('item_id');
      const price = interaction.options.getInteger('price');
      const result = await pool.query(
        'UPDATE shop_items SET price = $1, updated_at = NOW() WHERE id = $2 RETURNING name',
        [price, id]
      );
      if (result.rowCount === 0) return interaction.reply({ content: '❌ Item not found.', ephemeral: true });
      return interaction.reply({
        content: `✅ Updated **${result.rows[0].name}** price to ${formatMoney(price)}.`,
        ephemeral: true,
      });
    }

    if (sub === 'setstock') {
      const id = interaction.options.getInteger('item_id');
      const stock = interaction.options.getInteger('stock');
      const newStock = stock === -1 ? null : stock; // -1 means set to unlimited (NULL)

      const result = await pool.query(
        'UPDATE shop_items SET stock = $1, updated_at = NOW() WHERE id = $2 RETURNING name, stock',
        [newStock, id]
      );
      if (result.rowCount === 0) return interaction.reply({ content: '❌ Item not found.', ephemeral: true });

      const item = result.rows[0];
      const stockLabel = item.stock === null ? '♾️ Unlimited' : `${item.stock} remaining`;
      return interaction.reply({
        content: `✅ **${item.name}** stock set to: **${stockLabel}**.`,
        ephemeral: true,
      });
    }

    if (sub === 'toggle') {
      const id = interaction.options.getInteger('item_id');
      const available = interaction.options.getBoolean('available');
      await pool.query('UPDATE shop_items SET is_available = $1, updated_at = NOW() WHERE id = $2', [available, id]);
      return interaction.reply({ content: `✅ Item #${id} ${available ? 'enabled' : 'disabled'}.`, ephemeral: true });
    }

    if (sub === 'remove') {
      const id = interaction.options.getInteger('item_id');
      const result = await pool.query('DELETE FROM shop_items WHERE id = $1 RETURNING name', [id]);
      if (result.rowCount === 0) return interaction.reply({ content: '❌ Item not found.', ephemeral: true });
      return interaction.reply({ content: `✅ Removed **${result.rows[0].name}** from the shop.`, ephemeral: true });
    }
  },
};
