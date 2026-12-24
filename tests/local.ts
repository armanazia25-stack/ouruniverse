/** The whole site on this computer, with test passwords: main-password / edit-password. */
import { hashSecret } from '../server/secrets.js';
import { sql, supabaseProxy, useStack } from './setup.js';

useStack(54333);
supabaseProxy(54333);
for (const b of ['media', 'backup']) await fetch(`http://localhost:54331/${b}`, { method: 'PUT' });
sql(`update settings set main_hash='${await hashSecret('main-password')}', edit_hash='${await hashSecret('edit-password')}' where main_hash is null`);
await import('../scripts/dev-server.js');
