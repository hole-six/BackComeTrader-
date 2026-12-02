// Roles and permissions for /api/admin/*. The UI gate is cosmetic; every admin route checks a permission here.
//
//   admin   full panel (bootstrap: every verified address in ADMIN_EMAILS is an admin)
//   staff   support / operations: read finance, verify UID links, inbox, tickets, content, reward delivery
//   editor  content only (posts, categories, site CMS drafts); cannot publish
//   root    the single owner account (ROOT_ADMIN_EMAIL, else the first ADMIN_EMAILS entry): on top of admin it may
//           move money (with an e-mailed code), change e-mails, impersonate and grant roles
//   wallet reviewer: emails in WALLET_REVIEWERS (or any admin when the list is empty) may decide wallet reviews

export const ROLES = ['user', 'staff', 'editor', 'admin'];

const STAFF = [
  'admin.access', 'users.read', 'wallets.read', 'transactions.read', 'links.read', 'links.decide', 'exchanges.read',
  'events.write', 'campaigns.write', 'posts.write', 'posts.publish', 'rewards.read', 'rewards.write', 'referrals.read',
  'affiliate.read', 'consult.read', 'consult.write', 'tickets.read', 'tickets.write', 'dashboard.read',
];
const EDITOR = ['admin.access', 'posts.write', 'site.write', 'exchanges.read'];
const ADMIN = [
  ...STAFF, 'users.write', 'users.ban', 'withdrawals.decide', 'exchanges.write', 'referrals.write', 'affiliate.write',
  'payouts.build', 'broadcast.send', 'settings.read', 'settings.write', 'integrations.read', 'audit.read', 'site.write',
  'site.publish', 'system.read', 'wallet_reviews.decide',
];
const ROOT_ONLY = ['root', 'wallets.adjust', 'affiliate.import', 'payouts.approve', 'users.root', 'users.roles'];

const GRANTS = {
  staff: new Set(STAFF),
  editor: new Set(EDITOR),
  admin: new Set(ADMIN),
};

export class Roles {
  constructor({ adminEmails = [], rootEmail = '', walletReviewers = [] } = {}) {
    this.adminEmails = new Set(adminEmails.map((e) => e.toLowerCase()));
    this.rootEmail = String(rootEmail || adminEmails[0] || '').toLowerCase();
    this.walletReviewers = new Set(walletReviewers.map((e) => e.toLowerCase()));
  }

  /** The role that counts: ADMIN_EMAILS (verified) win, then the stored role. Unverified accounts are plain users. */
  roleOf(u) {
    if (!u || !u.email_verified_at || u.status !== 'active') return 'user';
    if (this.adminEmails.has(String(u.email).toLowerCase())) return 'admin';
    return ROLES.includes(u.role) ? u.role : 'user';
  }

  isRoot(u) {
    return Boolean(u && this.rootEmail && u.email_verified_at && u.status === 'active' && String(u.email).toLowerCase() === this.rootEmail);
  }

  can(u, perm) {
    if (!u) return false;
    if (ROOT_ONLY.includes(perm)) return this.isRoot(u);
    if (perm === 'wallet_reviews.decide' && this.walletReviewers.size) {
      return this.walletReviewers.has(String(u.email).toLowerCase()) && this.roleOf(u) !== 'user';
    }
    const g = GRANTS[this.roleOf(u)];
    return Boolean(g && g.has(perm));
  }

  /** Permission list for the UI (sidebar gating). */
  permissions(u) {
    const role = this.roleOf(u);
    const set = new Set(GRANTS[role] || []);
    if (this.isRoot(u)) ROOT_ONLY.forEach((p) => set.add(p));
    if (!this.can(u, 'wallet_reviews.decide')) set.delete('wallet_reviews.decide');
    else set.add('wallet_reviews.decide');
    return [...set].sort();
  }
}
