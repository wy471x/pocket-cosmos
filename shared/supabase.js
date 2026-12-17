/**
 * Pocket Cosmos — Shared Supabase Auth & Cloud Profile Module
 *
 * Reuses the exact same Supabase session key across the Hub and all games
 * hosted under this repository, enabling single sign-on across every world.
 */

export {
  AVATARS,
  MirageCloudClient as CosmosCloudClient,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  deriveAuthEmail,
  getAvatarMeta,
  validatePassword,
  validateUsername,
} from '../games/mirage-cloister/src/cloud.js';
