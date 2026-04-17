const pool = require('./db');
require('dotenv').config();

async function initDatabase() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        user_id VARCHAR(20) PRIMARY KEY,
        username VARCHAR(100),
        cash BIGINT NOT NULL DEFAULT 0,
        bank BIGINT NOT NULL DEFAULT 0,
        crypto BIGINT NOT NULL DEFAULT 0,
        last_crypto_conversion TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    // State bank (single row)
    await client.query(`
      CREATE TABLE IF NOT EXISTS state_bank (
        id INT PRIMARY KEY DEFAULT 1,
        balance BIGINT NOT NULL DEFAULT 0,
        updated_at TIMESTAMP DEFAULT NOW(),
        CONSTRAINT single_row CHECK (id = 1)
      )
    `);

    // Seed state bank if empty
    await client.query(`
      INSERT INTO state_bank (id, balance) VALUES (1, 0)
      ON CONFLICT (id) DO NOTHING
    `);

    // Inventory table
    await client.query(`
      CREATE TABLE IF NOT EXISTS inventory (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(20) NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        item_name VARCHAR(100) NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        acquired_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, item_name)
      )
    `);

    // Shop items table
    await client.query(`
      CREATE TABLE IF NOT EXISTS shop_items (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL UNIQUE,
        category VARCHAR(50) NOT NULL CHECK (category IN ('vehicles', 'weapons', 'planes')),
        price BIGINT NOT NULL,
        description TEXT,
        stock INT DEFAULT NULL,
        is_available BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    // Migrate: add stock column if upgrading existing database
    await client.query(`ALTER TABLE shop_items ADD COLUMN IF NOT EXISTS stock INT DEFAULT NULL`);

    // Marketplace listings
    await client.query(`
      CREATE TABLE IF NOT EXISTS marketplace_listings (
        id SERIAL PRIMARY KEY,
        seller_id VARCHAR(20) NOT NULL REFERENCES users(user_id),
        item_name VARCHAR(150) NOT NULL,
        price BIGINT NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        listed_at TIMESTAMP DEFAULT NOW(),
        is_active BOOLEAN DEFAULT true
      )
    `);

    // Taxes table
    await client.query(`
      CREATE TABLE IF NOT EXISTS taxes (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('user', 'role')),
        target_id VARCHAR(20) NOT NULL,
        rate DECIMAL(5,4) NOT NULL,
        interval_hours INT NOT NULL DEFAULT 24,
        deduct_from VARCHAR(10) NOT NULL DEFAULT 'cash' CHECK (deduct_from IN ('cash', 'bank')),
        is_active BOOLEAN DEFAULT true,
        last_run TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    // Transactions log (critical)
    await client.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(20),
        action_type VARCHAR(50) NOT NULL,
        amount BIGINT NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'cash',
        target_id VARCHAR(20),
        metadata JSONB DEFAULT '{}',
        timestamp TIMESTAMP DEFAULT NOW()
      )
    `);

    // Indexes for performance
    await client.query(`CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(action_type)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_transactions_time ON transactions(timestamp)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_marketplace_active ON marketplace_listings(is_active)`);

    await client.query('COMMIT');
    console.log('✅ Database initialized successfully');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Database init failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

initDatabase().then(() => process.exit(0)).catch(() => process.exit(1));
