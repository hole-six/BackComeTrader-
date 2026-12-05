#!/usr/bin/env node
// Vantage partner automation setup: postback token + report mailbox (server/partner-setup.mjs, docs/KEYS.md §5.5, §5.6).
//   sudo /opt/node24/bin/node /var/www/backcomtrader/api/vantage-setup.mjs [--dry-run] [--help]
import { cli } from './partner-setup.mjs';

cli('vantage');
