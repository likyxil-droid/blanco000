const pool = require('../database/db');
const { adjustBalance } = require('./userSystem');
const { addToStateFunds } = require('./stateBank');
const { logTransaction } = require('./transactionLog');
const { hasItem, removeItem, addItem } = require('./inventorySystem');

const MAX_ITEM_NAME_LENGTH = 80;

function sanitiseItemName(name) {
  return name.trim().replace(/[^a-zA-Z0-9 _\-().]/g, '').slice(0, MAX_ITEM_NAME_LENGTH);
}

async function createListing(sellerId, rawItemName, price, quantity = 1) {
  if (price <= 0) throw new Error('Price must be positive.');
  if (quantity <= 0) throw new Error('Quantity must be positive.');

  const itemName = sanitiseItemName(rawItemName);
  if (!itemName) throw new Error('Invalid item name.');

  // Check seller actually owns the item
  const owned = await hasItem(sellerId, itemName);
  if (!owned) throw new Error(`You don't have **${itemName}** in your inventory.`);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Deduct from inventory when listing
    await removeItem(sellerId, itemName, quantity, client);

    const result = await client.query(`
      INSERT INTO marketplace_listings (seller_id, item_name, price, quantity)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [sellerId, itemName, price, quantity]);

    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getListings(page = 1, pageSize = 10, search = null) {
  const offset = (page - 1) * pageSize;
  let query, params;

  if (search) {
    query = `
      SELECT ml.*, u.username as seller_name
      FROM marketplace_listings ml
      JOIN users u ON ml.seller_id = u.user_id
      WHERE ml.is_active = true AND LOWER(ml.item_name) LIKE $3
      ORDER BY ml.listed_at DESC
      LIMIT $1 OFFSET $2
    `;
    params = [pageSize, offset, `%${search.toLowerCase()}%`];
  } else {
    query = `
      SELECT ml.*, u.username as seller_name
      FROM marketplace_listings ml
      JOIN users u ON ml.seller_id = u.user_id
      WHERE ml.is_active = true
      ORDER BY ml.listed_at DESC
      LIMIT $1 OFFSET $2
    `;
    params = [pageSize, offset];
  }

  const result = await pool.query(query, params);
  return result.rows;
}

async function getListing(listingId) {
  const result = await pool.query(
    'SELECT * FROM marketplace_listings WHERE id = $1 AND is_active = true',
    [listingId]
  );
  return result.rows[0] || null;
}

async function buyListing(buyerId, listingId, taxRate = 0.05) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const listing = await client.query(
      'SELECT * FROM marketplace_listings WHERE id = $1 AND is_active = true FOR UPDATE',
      [listingId]
    );

    if (listing.rowCount === 0) throw new Error('Listing not found or already sold.');
    const item = listing.rows[0];

    if (item.seller_id === buyerId) throw new Error('You cannot buy your own listing.');

    const tax = Math.floor(item.price * taxRate);
    const sellerReceives = item.price - tax;

    await adjustBalance(buyerId, 'cash', -item.price, client);
    await adjustBalance(item.seller_id, 'cash', sellerReceives, client);
    if (tax > 0) {
      await addToStateFunds(tax, 'marketplace_tax', { listingId, buyerId, sellerId: item.seller_id }, client);
    }

    // Give item to buyer's inventory
    await addItem(buyerId, item.item_name, item.quantity, client);

    await client.query(
      'UPDATE marketplace_listings SET is_active = false WHERE id = $1',
      [listingId]
    );

    await logTransaction({
      userId: buyerId,
      actionType: 'marketplace_purchase',
      amount: item.price,
      currency: 'cash',
      targetId: item.seller_id,
      metadata: { listingId, itemName: item.item_name, quantity: item.quantity, tax, sellerReceives },
    }, client);

    await logTransaction({
      userId: item.seller_id,
      actionType: 'marketplace_sale',
      amount: sellerReceives,
      currency: 'cash',
      targetId: buyerId,
      metadata: { listingId, itemName: item.item_name, tax },
    }, client);

    await client.query('COMMIT');
    return { item, tax, sellerReceives };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function cancelListing(userId, listingId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(`
      UPDATE marketplace_listings
      SET is_active = false
      WHERE id = $1 AND seller_id = $2 AND is_active = true
      RETURNING *
    `, [listingId, userId]);

    if (result.rowCount === 0) throw new Error('Listing not found or not yours.');
    const listing = result.rows[0];

    // Return item to seller's inventory
    await addItem(userId, listing.item_name, listing.quantity, client);

    await client.query('COMMIT');
    return listing;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { createListing, getListings, getListing, buyListing, cancelListing };
