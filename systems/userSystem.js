const pool = require('../database/db');

/**
 * Ensures a user exists in the DB, creates them if not.
 * Called at the start of every command interaction.
 */
async function ensureUser(userId, username) {
  await pool.query(`
    INSERT INTO users (user_id, username)
    VALUES ($1, $2)
    ON CONFLICT (user_id) DO UPDATE SET username = EXCLUDED.username, updated_at = NOW()
  `, [userId, username]);
}

async function getUser(userId) {
  const result = await pool.query(
    'SELECT * FROM users WHERE user_id = $1',
    [userId]
  );
  return result.rows[0] || null;
}

async function getBalance(userId) {
  const user = await getUser(userId);
  if (!user) return null;
  return { cash: user.cash, bank: user.bank, crypto: user.crypto };
}

/**
 * Add or subtract from a balance. Throws if result would go negative.
 * @param {string} userId
 * @param {'cash'|'bank'|'crypto'} currency
 * @param {number} amount - can be negative to deduct
 * @param {object} client - optional pg client for transactions
 */
async function adjustBalance(userId, currency, amount, client = pool) {
  const allowed = ['cash', 'bank', 'crypto'];
  if (!allowed.includes(currency)) throw new Error('Invalid currency type');

  const result = await client.query(`
    UPDATE users
    SET ${currency} = ${currency} + $1, updated_at = NOW()
    WHERE user_id = $2 AND ${currency} + $1 >= 0
    RETURNING *
  `, [amount, userId]);

  if (result.rowCount === 0) {
    throw new Error(`Insufficient ${currency} balance.`);
  }
  return result.rows[0];
}

/**
 * Transfer between two currencies for the same user (e.g., cash -> bank)
 */
async function internalTransfer(userId, fromCurrency, toCurrency, amount) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await adjustBalance(userId, fromCurrency, -amount, client);
    await adjustBalance(userId, toCurrency, amount, client);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Transfer cash between two users
 */
async function transferBetweenUsers(fromId, toId, amount) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await adjustBalance(fromId, 'cash', -amount, client);
    await adjustBalance(toId, 'cash', amount, client);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  ensureUser,
  getUser,
  getBalance,
  adjustBalance,
  internalTransfer,
  transferBetweenUsers,
};
