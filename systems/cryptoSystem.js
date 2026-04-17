const pool = require('../database/db');
const { adjustBalance } = require('./userSystem');
const { addToStateFunds } = require('./stateBank');
const { hasItem } = require('./inventorySystem');
const { logTransaction } = require('./transactionLog');

const COOLDOWN_HOURS = parseInt(process.env.CRYPTO_COOLDOWN_HOURS || '4');

function calcFee(amount) {
  const rate = amount < 250_000 ? 0.15 : 0.30;
  return { fee: Math.floor(amount * rate), rate };
}

async function getCooldownStatus(userId) {
  const result = await pool.query(
    'SELECT last_crypto_conversion FROM users WHERE user_id = $1',
    [userId]
  );
  const last = result.rows[0]?.last_crypto_conversion;
  if (!last) return { onCooldown: false, remainingMs: 0 };

  const elapsed = Date.now() - new Date(last).getTime();
  const cooldownMs = COOLDOWN_HOURS * 60 * 60 * 1000;
  const remaining = cooldownMs - elapsed;
  return { onCooldown: remaining > 0, remainingMs: Math.max(0, remaining) };
}

function formatCooldown(ms) {
  const totalSeconds = Math.ceil(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${h}h ${m}m ${s}s`;
}

/**
 * Convert cash -> crypto
 */
async function cashToCrypto(userId, amount) {
  if (amount <= 0) throw new Error('Amount must be positive.');

  const ownsLedger = await hasItem(userId, 'ledger');
  if (!ownsLedger) throw new Error('You need a **Ledger** in your inventory to convert to crypto.');

  const { onCooldown, remainingMs } = await getCooldownStatus(userId);
  if (onCooldown) throw new Error(`Crypto conversion is on cooldown. Try again in **${formatCooldown(remainingMs)}**.`);

  const { fee, rate } = calcFee(amount);
  const cryptoReceived = amount - fee;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await adjustBalance(userId, 'cash', -amount, client);
    await adjustBalance(userId, 'crypto', cryptoReceived, client);
    await addToStateFunds(fee, 'crypto_fee', { userId, amount, fee, direction: 'to_crypto' }, client);

    await client.query(
      'UPDATE users SET last_crypto_conversion = NOW() WHERE user_id = $1',
      [userId]
    );

    await logTransaction({
      userId,
      actionType: 'crypto_convert_in',
      amount,
      currency: 'crypto',
      metadata: { fee, rate, cryptoReceived, direction: 'cash_to_crypto' },
    }, client);

    await client.query('COMMIT');
    return { cryptoReceived, fee, rate };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Convert crypto -> cash
 */
async function cryptoToCash(userId, amount) {
  if (amount <= 0) throw new Error('Amount must be positive.');

  const ownsLedger = await hasItem(userId, 'ledger');
  if (!ownsLedger) throw new Error('You need a **Ledger** in your inventory to convert crypto.');

  const { onCooldown, remainingMs } = await getCooldownStatus(userId);
  if (onCooldown) throw new Error(`Crypto conversion is on cooldown. Try again in **${formatCooldown(remainingMs)}**.`);

  const { fee, rate } = calcFee(amount);
  const cashReceived = amount - fee;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await adjustBalance(userId, 'crypto', -amount, client);
    await adjustBalance(userId, 'cash', cashReceived, client);
    await addToStateFunds(fee, 'crypto_fee', { userId, amount, fee, direction: 'to_cash' }, client);

    await client.query(
      'UPDATE users SET last_crypto_conversion = NOW() WHERE user_id = $1',
      [userId]
    );

    await logTransaction({
      userId,
      actionType: 'crypto_convert_out',
      amount,
      currency: 'crypto',
      metadata: { fee, rate, cashReceived, direction: 'crypto_to_cash' },
    }, client);

    await client.query('COMMIT');
    return { cashReceived, fee, rate };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { cashToCrypto, cryptoToCash, getCooldownStatus, formatCooldown };
