const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { isAdmin } = require('../../systems/authSystem');
const { createTax, listTaxes, deleteTax, toggleTax } = require('../../systems/taxSystem');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tax')
    .setDescription('[ADMIN] Manage taxes')
    .addSubcommand(sub =>
      sub.setName('create')
        .setDescription('Create a new tax')
        .addStringOption(opt => opt.setName('name').setDescription('Tax name').setRequired(true))
        .addStringOption(opt =>
          opt.setName('target_type')
            .setDescription('Apply to a user or role')
            .setRequired(true)
            .addChoices({ name: 'User', value: 'user' }, { name: 'Role', value: 'role' })
        )
        .addStringOption(opt => opt.setName('target_id').setDescription('User ID or Role ID').setRequired(true))
        .addNumberOption(opt => opt.setName('rate').setDescription('Tax rate (e.g. 0.05 = 5%)').setRequired(true).setMinValue(0.0001).setMaxValue(1))
        .addIntegerOption(opt => opt.setName('interval_hours').setDescription('How often to collect (hours)').setRequired(true).setMinValue(1))
        .addStringOption(opt =>
          opt.setName('deduct_from')
            .setDescription('Deduct from cash or bank')
            .setRequired(false)
            .addChoices({ name: 'Cash', value: 'cash' }, { name: 'Bank', value: 'bank' })
        )
    )
    .addSubcommand(sub =>
      sub.setName('list').setDescription('List all taxes')
    )
    .addSubcommand(sub =>
      sub.setName('delete')
        .setDescription('Delete a tax')
        .addIntegerOption(opt => opt.setName('tax_id').setDescription('Tax ID').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('toggle')
        .setDescription('Enable or disable a tax')
        .addIntegerOption(opt => opt.setName('tax_id').setDescription('Tax ID').setRequired(true))
        .addBooleanOption(opt => opt.setName('active').setDescription('Enable or disable').setRequired(true))
    ),

  async execute(interaction) {
    if (!isAdmin(interaction.member)) {
      return interaction.reply({ content: '❌ Admins only.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'create') {
      const tax = await createTax({
        name: interaction.options.getString('name'),
        targetType: interaction.options.getString('target_type'),
        targetId: interaction.options.getString('target_id'),
        rate: interaction.options.getNumber('rate'),
        intervalHours: interaction.options.getInteger('interval_hours'),
        deductFrom: interaction.options.getString('deduct_from') || 'cash',
      });

      return interaction.reply({
        content: `✅ Tax **${tax.name}** created (ID: ${tax.id}) — ${(tax.rate * 100).toFixed(2)}% every ${tax.interval_hours}h from ${tax.deduct_from}.`,
        ephemeral: true,
      });
    }

    if (sub === 'list') {
      const taxes = await listTaxes();
      if (taxes.length === 0) return interaction.reply({ content: 'No taxes configured.', ephemeral: true });

      const embed = new EmbedBuilder()
        .setTitle('📋 Active Taxes')
        .setColor(0xC0392B)
        .setTimestamp();

      for (const t of taxes) {
        embed.addFields({
          name: `[${t.id}] ${t.name} — ${t.is_active ? '🟢' : '🔴'}`,
          value: `Rate: ${(t.rate * 100).toFixed(2)}% | Every ${t.interval_hours}h | From: ${t.deduct_from} | Target: ${t.target_type} ${t.target_id}`,
        });
      }

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (sub === 'delete') {
      const id = interaction.options.getInteger('tax_id');
      await deleteTax(id);
      return interaction.reply({ content: `✅ Tax #${id} deleted.`, ephemeral: true });
    }

    if (sub === 'toggle') {
      const id = interaction.options.getInteger('tax_id');
      const active = interaction.options.getBoolean('active');
      await toggleTax(id, active);
      return interaction.reply({ content: `✅ Tax #${id} ${active ? 'enabled' : 'disabled'}.`, ephemeral: true });
    }
  },
};
