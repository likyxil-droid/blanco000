const pool = require('../database/db');

/**
 * Log every economic action.
 * @param {object} opts
 * @param {string} opts.userId
 * @param {string} opts.actionType - e.g. 'payout', 'transfer', 'tax', 'shop_purchase', 'marketplace_sale', 'crypto_convert'
 * @param {number} opts.amount
 * @param {string} opts.currency - 'cash', 'bank', 'crypto'
 * @param {string|null} opts.targetId
 * @param {object} opts.metadata - any extra data
 * @param {object} client - optional pg client
 */
async function logTransaction({ userId, actionType, amount, currency = 'cash', targetId = null, metadata = {} }, client = pool) {
  await client.query(`
    INSERT INTO transactions (user_id, action_type, amount, currency, target_id, metadata)
    VALUES ($1, $2, $3, $4, $5, $6)
  `, [userId, actionType, amount, currency, targetId, JSON.stringify(metadata)]);
}

async function getTransactionHistory(userId, limit = 20) {
  const result = await pool.query(`
    SELECT * FROM transactions
    WHERE user_id = $1
    ORDER BY timestamp DESC
    LIMIT $2
  `, [userId, limit]);
  return result.rows;
}

async function getRecentTransactions(limit = 50) {
  const result = await pool.query(`
    SELECT t.*, u.username
    FROM transactions t
    LEFT JOIN users u ON t.user_id = u.user_id
    ORDER BY t.timestamp DESC
    LIMIT $1
  `, [limit]);
  return result.rows;
}

module.exports = { logTransaction, getTransactionHistory, getRecentTransactions };
