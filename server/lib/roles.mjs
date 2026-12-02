// Roles and permissions for /api/admin/*. The UI gate is cosmetic; every admin route checks a permission here.
//
//   admin   full panel (bootstrap: every verified address in ADMIN_EMAILS is an admin)
//   staff   support / operations: read finance, verify UID links, inbox, tickets, content, reward delivery
//   editor  content only (posts, categories, site CMS drafts); cannot publish
//   root    the single owner account (ROOT_ADMIN_EMAIL, else the first ADMIN_EMAILS entry): on top of admin it may
//           move money (with an e-mailed code), change e-mails, impersonate and grant roles
//   wallet reviewer: emails in WALLET_REVIEWERS (or any admin when the list is empty) may decide wallet reviews

// The two hard-coded admin accounts (owner decision 2026-12-02); these are the only exceptions in code.
//   (B) OWNER_EMAIL: the owner's Gmail. Always admin + root once verified and active, whatever ADMIN_EMAILS /
//       ROOT_ADMIN_EMAIL say.
//   (A) the local admin: signs in with the username LOCAL_ADMIN_USERNAME plus a password, never through Gmail. It is
//       stored under the reserved address LOCAL_ADMIN_EMAIL (RFC 2606 .invalid: it can never receive mail, and nobody
//       can register or be moved onto it). Admin while active; never root, so root money actions stay with (B).
//       Created / reset only by the owner on the VPS: server/create-admin.mjs.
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
    this.adminEmails = new Set([...adminEmails.map((e) => e.toLowerCase()), OWNER_EMAIL]);
    this.rootEmail = String(rootEmail || adminEmails[0] || '').toLowerCase();
    this.walletReviewers = new Set(walletReviewers.map((e) => e.toLowerCase()));
  }

  /** The role that counts: the local admin, then ADMIN_EMAILS + OWNER_EMAIL (verified), then the stored role. Unverified accounts are plain users. */
  roleOf(u) {
    if (!u || u.status !== 'active') return 'user';
    if (isLocalAdmin(u)) return 'admin'; // (A): no e-mail to verify
    if (!u.email_verified_at) return 'user';
    if (this.adminEmails.has(lc(u.email))) return 'admin'; // includes OWNER_EMAIL
    return ROLES.includes(u.role) ? u.role : 'user';
  }

  isRoot(u) {
    if (!u || u.status !== 'active' || !u.email_verified_at || isLocalAdmin(u)) return false; // (A) is never root
    const email = lc(u.email);
    return email === OWNER_EMAIL || Boolean(this.rootEmail && email === this.rootEmail);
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
