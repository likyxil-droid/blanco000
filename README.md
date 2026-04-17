# 💰 GTA V Roleplay Economy Bot

A full-featured, auditable Discord economy bot for GTA V roleplay servers. Built with Discord.js v14 and PostgreSQL.

---

## 📁 Project Structure

```
gta-economy-bot/
├── index.js                  # Bot entry point
├── deploy-commands.js        # Register slash commands with Discord
├── .env.example              # Environment variable template
├── commands/
│   ├── economy/
│   │   ├── bal.js            # /bal
│   │   ├── banking.js        # /deposit /withdraw
│   │   ├── transfer.js       # /transfer
│   │   └── inventory.js      # /inventory
│   ├── crypto/
│   │   └── crypto.js         # /crypto buy|sell|status
│   ├── shop/
│   │   └── shop.js           # /shop browse|buy
│   ├── marketplace/
│   │   └── market.js         # /market list|browse|buy|cancel
│   └── admin/
│       ├── payout.js         # /payout
│       ├── statefunds.js     # /statefunds view|deposit|withdraw
│       ├── tax.js            # /tax create|list|delete|toggle
│       ├── shopmanage.js     # /shopmanage add|setprice|toggle|remove
│       ├── giveitem.js       # /giveitem
│       └── logs.js           # /logs player|recent
├── systems/
│   ├── userSystem.js         # Balance management, auto-create users
│   ├── cryptoSystem.js       # Crypto conversion with tiered fees & cooldowns
│   ├── taxSystem.js          # Tax creation and cron scheduling
│   ├── stateBank.js          # State funds (government treasury)
│   ├── inventorySystem.js    # Item storage
│   ├── marketplaceSystem.js  # P2P marketplace with tax
│   ├── transactionLog.js     # Immutable audit log
│   ├── authSystem.js         # Role-based permission checks
│   └── formatters.js         # Currency formatting helpers
└── database/
    ├── db.js                 # PostgreSQL connection pool
    └── init.js               # Schema initialisation script
```

---

## ⚙️ Setup

### 1. Prerequisites
- Node.js 18+
- PostgreSQL 14+

### 2. Install dependencies
```bash
npm install
```

### 3. Configure environment
```bash
cp .env.example .env
```
Fill in `.env`:
```
DISCORD_TOKEN=your_bot_token
CLIENT_ID=your_application_id
GUILD_ID=your_server_id
DB_HOST=localhost
DB_PORT=5432
DB_NAME=gta_economy
DB_USER=postgres
DB_PASSWORD=yourpassword
ADMIN_ROLE_IDS=role_id_1,role_id_2
DIRECTOR_ROLE_IDS=role_id_3
TRANSFER_DAILY_LIMIT=1000000
MARKETPLACE_TAX_RATE=0.05
CRYPTO_COOLDOWN_HOURS=4
```

### 4. Create the database
```bash
psql -U postgres -c "CREATE DATABASE gta_economy;"
```

### 5. Initialise the schema
```bash
npm run db:init
```

### 6. Register slash commands
```bash
npm run deploy
```

### 7. Start the bot
```bash
npm start
```

---

## 🎮 Commands Reference

### Economy
| Command | Description |
|---|---|
| `/bal` | View your cash, bank, and crypto balances |
| `/deposit <amount>` | Move cash into your bank |
| `/withdraw <amount>` | Move bank funds to cash |
| `/transfer <player> <amount>` | Send cash to another player |
| `/inventory` | View your item inventory |

### Crypto
| Command | Description |
|---|---|
| `/crypto buy <amount>` | Convert cash → crypto (requires Ledger) |
| `/crypto sell <amount>` | Convert crypto → cash (requires Ledger) |
| `/crypto status` | Check cooldown status |

**Fee tiers:**
- Under $250,000 → **15% fee**
- $250,000 and above → **30% fee**
- Fees go to state funds. 4-hour cooldown enforced both ways.

### Shop
| Command | Description |
|---|---|
| `/shop browse [category]` | Browse vehicles, weapons, planes |
| `/shop buy <item_id>` | Purchase an item |

### Marketplace
| Command | Description |
|---|---|
| `/market list <item> <price>` | List an item for sale |
| `/market browse` | Browse player listings |
| `/market buy <listing_id>` | Buy a listing |
| `/market cancel <listing_id>` | Cancel your listing |

### Admin
| Command | Description |
|---|---|
| `/payout <player> <amount>` | Inject money into the economy |
| `/statefunds view` | View government treasury balance |
| `/statefunds deposit <amount>` | Add to state funds |
| `/statefunds withdraw <amount> <recipient>` | Move state funds to a player |
| `/tax create` | Create a new recurring tax |
| `/tax list` | View all taxes |
| `/tax delete <id>` | Delete a tax |
| `/tax toggle <id> <true/false>` | Enable/disable a tax |
| `/shopmanage add` | Add shop item |
| `/shopmanage setprice <id> <price>` | Update item price |
| `/shopmanage toggle <id>` | Enable/disable item |
| `/shopmanage remove <id>` | Remove item |
| `/giveitem <player> <item>` | Give item to player |
| `/logs player <player>` | View a player's transaction history |
| `/logs recent` | View recent server-wide transactions |

---

## 💡 Economy Rules

- **Crypto is never taxed** — taxes only apply to cash and bank balances
- **State funds** collect: crypto fees, marketplace tax, taxes, manual deposits
- **Negative balances are blocked** — all operations validate before writing
- **Every action is logged** — full audit trail in the `transactions` table

---

## 🚀 Deploying to VPS

1. Copy the project to your VPS
2. Install Node.js and PostgreSQL on the VPS
3. Update `.env` with your VPS database credentials
4. Run `npm run db:init` and `npm run deploy` once
5. Use `pm2` for process management:
```bash
npm install -g pm2
pm2 start index.js --name gta-economy-bot
pm2 save
pm2 startup
```
