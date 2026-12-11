// Admin is operated by the verified account selected by ROOT_ADMIN_EMAIL and, at the owner's request (2026-12-11),
// also by the local login "administrator" (username + password, no e-mail). Both get the full panel.
export const OWNER_EMAIL = 'backcomtrader.vn@gmail.com';
export const LOCAL_ADMIN_USERNAME = 'administrator';
export const LOCAL_ADMIN_EMAIL = 'administrator@local.invalid';

const lc = (v) => String(v ?? '').trim().toLowerCase();
/** True for the local admin account (A). */
export const isLocalAdmin = (u) => Boolean(u) && lc(u.email) === LOCAL_ADMIN_EMAIL;
/** Addresses in the reserved .invalid TLD (RFC 2606): never mailed, never registrable. */
export const isReservedEmail = (email) => /\.invalid$/.test(lc(email));
/** Login identifier -> stored address: the username "administrator" maps to the local admin, anything else is an e-mail. */
export const loginEmail = (id) => (lc(id) === LOCAL_ADMIN_USERNAME ? LOCAL_ADMIN_EMAIL : lc(id));

export const ROLES = ['user', 'admin'];

const ADMIN = new Set([
  'admin.access', 'users.read', 'wallets.read', 'transactions.read', 'links.read', 'links.decide', 'exchanges.read',
  'events.write', 'campaigns.write', 'posts.write', 'posts.publish', 'rewards.read', 'rewards.write', 'referrals.read',
  'affiliate.read', 'consult.read', 'consult.write', 'tickets.read', 'tickets.write', 'dashboard.read',
  'users.write', 'users.ban', 'withdrawals.decide', 'exchanges.write', 'referrals.write', 'affiliate.write',
  'payouts.build', 'broadcast.send', 'settings.read', 'settings.write', 'integrations.read', 'audit.read', 'site.write',
  'site.publish', 'system.read', 'wallet_reviews.decide',
  'root', 'wallets.adjust', 'affiliate.import', 'payouts.approve', 'users.root',
]);

export class Roles {
  constructor({ adminEmails = [], rootEmail = '' } = {}) {
    this.rootEmail = lc(rootEmail || adminEmails[0] || OWNER_EMAIL);
  }

  roleOf(u) {
    return this.isRoot(u) ? 'admin' : 'user';
  }

  isRoot(u) {
    if (!u || u.status !== 'active') return false;
    if (isLocalAdmin(u)) return true; // owner 2026-12-11: the local "administrator" login operates Admin too
    return Boolean(u.email_verified_at && !isReservedEmail(u.email) && lc(u.email) === this.rootEmail);
  }

  can(u, perm) {
    return this.isRoot(u) && ADMIN.has(perm);
  }

  /** Permission list for the UI (sidebar gating). */
  permissions(u) {
    return this.isRoot(u) ? [...ADMIN].sort() : [];
  }
}
