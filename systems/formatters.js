/**
 * Format a number as GTA-style currency: $1,250,000
 */
function formatMoney(amount) {
  return `$${Number(amount).toLocaleString('en-US')}`;
}

/**
 * Format crypto with Ƀ symbol
 */
function formatCrypto(amount) {
  return `Ƀ${Number(amount).toLocaleString('en-US')}`;
}

function formatBalance(cash, bank, crypto) {
  return [
    `💵 **Cash:** ${formatMoney(cash)}`,
    `🏦 **Bank:** ${formatMoney(bank)}`,
    `🔐 **Crypto:** ${formatCrypto(crypto)}`,
  ].join('\n');
}

module.exports = { formatMoney, formatCrypto, formatBalance };
