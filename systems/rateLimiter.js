/**
 * In-memory rate limiter for slash commands.
 * Keyed by `userId:commandName`. Resets on bot restart (intentional for simplicity).
 * For VPS deployments with multiple shards, replace with Redis.
 */

const cooldowns = new Map();

/**
 * Check if a user is rate-limited for a given command.
 * @param {string} userId
 * @param {string} commandName
 * @param {number} limitMs - cooldown window in milliseconds
 * @param {number} maxUses - max uses within the window
 * @returns {{ limited: boolean, retryAfterMs: number }}
 */
function checkRateLimit(userId, commandName, limitMs = 3000, maxUses = 1) {
  const key = `${userId}:${commandName}`;
  const now = Date.now();

  if (!cooldowns.has(key)) {
    cooldowns.set(key, { uses: 1, windowStart: now });
    return { limited: false, retryAfterMs: 0 };
  }

  const entry = cooldowns.get(key);
  const elapsed = now - entry.windowStart;

  if (elapsed > limitMs) {
    // Window expired, reset
    cooldowns.set(key, { uses: 1, windowStart: now });
    return { limited: false, retryAfterMs: 0 };
  }

  if (entry.uses >= maxUses) {
    const retryAfterMs = limitMs - elapsed;
    return { limited: true, retryAfterMs };
  }

  entry.uses++;
  return { limited: false, retryAfterMs: 0 };
}

function formatRetry(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Rate limit configs per command name.
 * [windowMs, maxUses]
 */
const RATE_LIMITS = {
  transfer:   [5_000,  1],   // 1 per 5s
  deposit:    [3_000,  1],
  withdraw:   [3_000,  1],
  'market':   [4_000,  1],
  'crypto':   [5_000,  1],
  payout:     [3_000,  1],
  bal:        [2_000,  3],
  shop:       [3_000,  2],
  inventory:  [2_000,  3],
};

/**
 * Apply rate limit for an interaction. Returns true if limited (caller should abort).
 */
async function applyRateLimit(interaction) {
  const cmd = interaction.commandName;
  const config = RATE_LIMITS[cmd];
  if (!config) return false;

  const [windowMs, maxUses] = config;
  const { limited, retryAfterMs } = checkRateLimit(interaction.user.id, cmd, windowMs, maxUses);

  if (limited) {
    await interaction.reply({
      content: `⏱️ Slow down! Try \`/${cmd}\` again in **${formatRetry(retryAfterMs)}**.`,
      ephemeral: true,
    });
    return true;
  }

  return false;
}

// Cleanup stale entries every 10 minutes to prevent memory leak
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cooldowns.entries()) {
    if (now - entry.windowStart > 60_000) cooldowns.delete(key);
  }
}, 10 * 60 * 1000);

module.exports = { checkRateLimit, applyRateLimit };
