const pool = require('../database/db');

async function getInventory(userId) {
  const result = await pool.query(`
    SELECT item_name, quantity FROM inventory
    WHERE user_id = $1
    ORDER BY item_name
  `, [userId]);
  return result.rows;
}

async function hasItem(userId, itemName) {
  const result = await pool.query(`
    SELECT quantity FROM inventory
    WHERE user_id = $1 AND item_name = $2 AND quantity > 0
  `, [userId, itemName.toLowerCase()]);
  return result.rows.length > 0;
}

async function addItem(userId, itemName, quantity = 1, client = pool) {
  await client.query(`
    INSERT INTO inventory (user_id, item_name, quantity)
    VALUES ($1, $2, $3)
    ON CONFLICT (user_id, item_name) DO UPDATE SET quantity = inventory.quantity + EXCLUDED.quantity
  `, [userId, itemName.toLowerCase(), quantity]);
}

async function removeItem(userId, itemName, quantity = 1, client = pool) {
  const result = await client.query(`
    UPDATE inventory
    SET quantity = quantity - $3
    WHERE user_id = $1 AND item_name = $2 AND quantity >= $3
    RETURNING quantity
  `, [userId, itemName.toLowerCase(), quantity]);

  if (result.rowCount === 0) throw new Error(`You don't have enough of that item.`);
  return result.rows[0].quantity;
}

module.exports = { getInventory, hasItem, addItem, removeItem };
