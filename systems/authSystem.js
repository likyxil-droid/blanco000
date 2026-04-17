require('dotenv').config();

const ADMIN_ROLE_IDS = (process.env.ADMIN_ROLE_IDS || '').split(',').filter(Boolean);
const DIRECTOR_ROLE_IDS = (process.env.DIRECTOR_ROLE_IDS || '').split(',').filter(Boolean);
const PRIVILEGED_IDS = [...new Set([...ADMIN_ROLE_IDS, ...DIRECTOR_ROLE_IDS])];

function isAdmin(member) {
  return ADMIN_ROLE_IDS.some(id => member.roles.cache.has(id)) || member.permissions.has('Administrator');
}

function isDirector(member) {
  return DIRECTOR_ROLE_IDS.some(id => member.roles.cache.has(id));
}

function isPrivileged(member) {
  return isAdmin(member) || isDirector(member);
}

module.exports = { isAdmin, isDirector, isPrivileged };
