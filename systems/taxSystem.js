const pool = require('../database/db');
const { adjustBalance, getUser } = require('./userSystem');
const { addToStateFunds } = require('./stateBank');
const { logTransaction } = require('./transactionLog');
const { formatMoney } = require('./formatters');
const cron = require('node-cron');

async function createTax({ name, targetType, targetId, rate, intervalHours, deductFrom }) {
  const result = await pool.query(`
    INSERT INTO taxes (name, target_type, target_id, rate, interval_hours, deduct_from)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *
  `, [name, targetType, targetId, rate, intervalHours, deductFrom]);
  return result.rows[0];
}

async function listTaxes() {
  const result = await pool.query('SELECT * FROM taxes ORDER BY created_at DESC');
  return result.rows;
}

async function deleteTax(taxId) {
  await pool.query('DELETE FROM taxes WHERE id = $1', [taxId]);
}

async function toggleTax(taxId, isActive) {
  await pool.query('UPDATE taxes SET is_active = $1 WHERE id = $2', [isActive, taxId]);
}

/**
 * Send a DM to a user notifying them of a tax deduction.
 * Silently ignores failures (user may have DMs off).
 */
async function notifyTaxDM(discordClient, userId, taxName, taxAmount, currency, remaining) {
  try {
    const user = await discordClient.users.fetch(userId);
    await user.send(
      `🏛️ **Tax Notice — Los Santos Government**\n` +
      `**${taxName}** has deducted **${formatMoney(taxAmount)}** from your ${currency}.\n` +
      `Remaining ${currency} balance: **${formatMoney(remaining)}**`
    );
  } catch {
    // DMs disabled or user not found — silently skip
  }
}

/**
 * Run a single tax against all eligible users.
 * Handles catch-up: if the bot was offline and multiple cycles were missed,
 * it runs the tax once per missed cycle up to a max of 3 catch-up cycles.
 */
async function runTax(tax, guildMembers, discordClient, cyclesOverdue = 1) {
  const cycles = Math.min(cyclesOverdue, 3); // cap catch-up at 3 cycles
  let eligibleUserIds = [];

  if (tax.target_type === 'user') {
    eligibleUserIds = [tax.target_id];
  } else if (tax.target_type === 'role') {
    eligibleUserIds = guildMembers
      .filter(m => m.roles.cache.has(tax.target_id))
      .map(m => m.id);
  }

  for (let cycle = 0; cycle < cycles; cycle++) {
    for (const userId of eligibleUserIds) {
      try {
        const user = await getUser(userId);
        if (!user) continue;

        const balance = tax.deduct_from === 'bank' ? user.bank : user.cash;
        if (balance <= 0) continue;

        const taxAmount = Math.floor(balance * parseFloat(tax.rate));
        if (taxAmount <= 0) continue;

        const client = await pool.connect();
        let remainingBalance;
        try {
          await client.query('BEGIN');
          const updated = await adjustBalance(userId, tax.deduct_from, -taxAmount, client);
          remainingBalance = tax.deduct_from === 'bank' ? updated.bank : updated.cash;
          await addToStateFunds(taxAmount, 'tax', { taxId: tax.id, taxName: tax.name, userId, cycle }, client);
          await logTransaction({
            userId,
            actionType: 'tax_deduction',
            amount: taxAmount,
            currency: tax.deduct_from,
            metadata: { taxId: tax.id, taxName: tax.name, rate: tax.rate, catchUpCycle: cycle },
          }, client);
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          console.error(`Tax run failed for user ${userId} (cycle ${cycle}):`, err.message);
          continue;
        } finally {
          client.release();
        }

        // DM notification (only on first cycle to avoid spam)
        if (cycle === 0 && discordClient) {
          await notifyTaxDM(discordClient, userId, tax.name, taxAmount, tax.deduct_from, remainingBalance);
        }
      } catch (err) {
        console.error(`Error processing tax for user ${userId}:`, err.message);
      }
    }
  }

  await pool.query('UPDATE taxes SET last_run = NOW() WHERE id = $1', [tax.id]);
}

/**
 * Start cron job that checks taxes every 30 minutes.
 * On each tick, calculates how many cycles were missed and catches up.
 */
function startTaxScheduler(discordClient) {
  // Also run immediately on startup to catch any missed cycles from downtime
  async function processTaxes() {
    try {
      const result = await pool.query('SELECT * FROM taxes WHERE is_active = true');
      const taxes = result.rows;
      if (taxes.length === 0) return;

      const guild = discordClient.guilds.cache.get(process.env.GUILD_ID);
      if (!guild) return;

      const members = await guild.members.fetch();
      const memberList = Array.from(members.values());

      for (const tax of taxes) {
        const intervalMs = tax.interval_hours * 60 * 60 * 1000;
        const lastRun = tax.last_run ? new Date(tax.last_run) : new Date(0);
        const elapsed = Date.now() - lastRun.getTime();

        if (elapsed >= intervalMs) {
          // Calculate how many full cycles were missed
          const cyclesOverdue = Math.floor(elapsed / intervalMs);
          console.log(`Running tax: "${tax.name}" (${cyclesOverdue} cycle(s) overdue)`);
          await runTax(tax, memberList, discordClient, cyclesOverdue);
        }
      }
    } catch (err) {
      console.error('Tax scheduler error:', err);
    }
  }

  // Run on startup after a short delay to let guild data load
  setTimeout(processTaxes, 10_000);

  // Then run every 30 minutes
  cron.schedule('*/30 * * * *', processTaxes);
}

module.exports = { createTax, listTaxes, deleteTax, toggleTax, startTaxScheduler };

