// Discord REST permission flags and overwrite order.
// https://docs.discord.com/developers/topics/permissions
const ADMIN = 1n << 3n;
const VIEW = 1n << 10n;
const SEND = 1n << 11n;
const HISTORY = 1n << 16n;
const MANAGE = 1n << 34n;
const CREATE_PRIVATE = 1n << 36n;
const THREAD_SEND = 1n << 38n;
const MEMBERS = VIEW | THREAD_SEND | HISTORY;
const MODERATOR = MEMBERS | MANAGE;
export const THREAD_PERMS = MODERATOR | SEND | HISTORY | CREATE_PRIVATE;

const failure = (reason, moderatorId = '') => ({ ok: false, reason, moderatorId });
const invalid = () => failure('data');
const has = (permissions, mask) => (permissions & mask) === mask;
const snowflake = id => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id) && BigInt(id) < 1n << 64n;
const flagString = value => typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value);

// Evaluate a role as a member with just that role. Only the actual bot
// evaluation may use the bot's personal overwrite.
function effective(guildId, permissions, overwrites, roleIds, userId) {
  let bits = permissions.get(guildId);
  for (const id of roleIds) bits |= permissions.get(id);
  if (bits & ADMIN) return bits | THREAD_PERMS;

  const everyone = overwrites.get(guildId);
  if (everyone) bits = (bits & ~everyone.deny) | everyone.allow;
  let deny = 0n;
  let allow = 0n;
  for (const id of roleIds) {
    const overwrite = overwrites.get(id);
    if (!overwrite) continue;
    deny |= overwrite.deny;
    allow |= overwrite.allow;
  }
  bits = (bits & ~deny) | allow;
  const personal = overwrites.get(userId);
  if (personal) bits = (bits & ~personal.deny) | personal.allow;
  return bits;
}

// The caller supplies a guild channel, full guild role list and the bot's
// guild member object. The guild owner has access independent of these roles.
export function deskAccess(channel, roles, member, guildId) {
  if (!snowflake(guildId) || !snowflake(channel?.guild_id) || !snowflake(channel.id)) return invalid();
  if (channel.guild_id !== guildId || channel.type !== 0 || channel.name !== 'tickets') return failure('channel');
  if (!Array.isArray(roles) || !Array.isArray(channel.permission_overwrites) || !Array.isArray(member?.roles)) return invalid();
  if (!snowflake(member.user?.id) || (member.user.bot !== undefined && member.user.bot !== true)) return invalid();
  if (member.guild_id !== undefined && member.guild_id !== guildId) return invalid();
  if (member.pending !== undefined && typeof member.pending !== 'boolean') return invalid();
  if (member.pending === true || (member.communication_disabled_until != null &&
      !(Date.parse(member.communication_disabled_until) <= Date.now()))) return failure('bot');

  const permissions = new Map();
  let moderatorId = '';
  for (const role of roles) {
    if (!snowflake(role?.id) || permissions.has(role.id) || !flagString(role.permissions)) return invalid();
    if (typeof role.name !== 'string' || !role.name.trim()) return invalid();
    if (role.managed !== undefined && typeof role.managed !== 'boolean') return invalid();
    if ((role.id === guildId) !== (role.name === '@everyone')) return invalid();
    if (role.name === 'Moderator') {
      if (moderatorId || role.managed === true) return invalid();
      moderatorId = role.id;
    }
    permissions.set(role.id, BigInt(role.permissions));
  }
  if (!permissions.has(guildId) || !moderatorId || permissions.has(member.user.id)) return invalid();
  const assigned = new Set(member.roles);
  if (assigned.size !== member.roles.length || assigned.has(guildId)) return invalid();
  for (const id of assigned) if (!permissions.has(id)) return invalid();

  const overwrites = new Map();
  for (const entry of channel.permission_overwrites) {
    if (!snowflake(entry?.id) || overwrites.has(entry.id)) return invalid();
    if (entry.type !== (permissions.has(entry.id) ? 0 : 1)) return invalid();
    if (!flagString(entry.allow) || !flagString(entry.deny)) return invalid();
    const allow = BigInt(entry.allow);
    const deny = BigInt(entry.deny);
    if (allow & deny) return invalid();
    overwrites.set(entry.id, { allow, deny });
  }

  const members = effective(guildId, permissions, overwrites, []);
  if (!has(members, MEMBERS) || (members & (ADMIN | MANAGE))) return failure('members');
  // Private threads are visible to every thread manager. Block unrelated member
  // roles and individual grants, even when the base @everyone role is safe.
  for (const role of roles) {
    if (role.id === guildId || role.id === moderatorId || role.name === 'Owner' || role.managed) continue;
    if (effective(guildId, permissions, overwrites, [role.id]) & (ADMIN | MANAGE)) return failure('members');
  }
  for (const entry of channel.permission_overwrites) {
    if (entry.type === 1 && entry.id !== member.user.id && (BigInt(entry.allow) & MANAGE)) return failure('members');
  }
  const bot = effective(guildId, permissions, overwrites, assigned, member.user.id);
  if (!has(bot, THREAD_PERMS)) return failure('bot');
  const moderator = effective(guildId, permissions, overwrites, [moderatorId]);
  if (!has(moderator, MODERATOR)) return failure('moderator', moderatorId);
  return { ok: true, reason: '', moderatorId };
}
