const pool = require('../database/db');
const { logTransaction } = require('./transactionLog');

async function getStateFunds() {
  const result = await pool.query('SELECT balance FROM state_bank WHERE id = 1');
  return result.rows[0]?.balance ?? 0;
}

async function addToStateFunds(amount, reason = 'fee', metadata = {}, client = pool) {
  await client.query(`
    UPDATE state_bank SET balance = balance + $1, updated_at = NOW() WHERE id = 1
  `, [amount]);
  await logTransaction({
    userId: 'STATE',
    actionType: `state_deposit_${reason}`,
    amount,
    currency: 'cash',
    metadata,
  }, client);
}

async function withdrawFromStateFunds(amount, adminId, reason) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(`
      UPDATE state_bank SET balance = balance - $1, updated_at = NOW()
      WHERE id = 1 AND balance - $1 >= 0
      RETURNING balance
    `, [amount]);

    if (result.rowCount === 0) throw new Error('Insufficient state funds.');

    await logTransaction({
      userId: 'STATE',
      actionType: 'state_withdrawal',
      amount,
      currency: 'cash',
      targetId: adminId,
      metadata: { reason, adminId },
    }, client);

    await client.query('COMMIT');
    return result.rows[0].balance;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { getStateFunds, addToStateFunds, withdrawFromStateFunds };
