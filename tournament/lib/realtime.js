/**
 * Supabase Realtime: after each change the server broadcasts a tiny "changed" message
 * (just the new version number). Phones then fetch the latest public scores.
 * Nothing private (PINs, scorer names) ever goes through Realtime.
 */
const CHANNEL = 'tournament-live';

function supabaseConfig(env = process.env) {
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  // Works with legacy JWT keys (anon / service_role) and the new sb_publishable_ / sb_secret_ keys.
  const anonKey = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';
  return url && anonKey ? { url, anonKey, serviceKey, channel: CHANNEL } : null;
}

// One channel per tournament: 'tournament-live' (main) and 'tournament-live-u16'.
const channelFor = (cfg, tid = 'main') => tid === 'main' ? cfg.channel : `${cfg.channel}-${tid}`;
async function supabaseBroadcast(cfg, version, tid = 'main') {
  if (!cfg) return;
  const key = cfg.serviceKey || cfg.anonKey;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(`${cfg.url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      signal: ctrl.signal,
      // New sb_ keys are not JWTs: send them only as apikey. Legacy JWT keys also go in Authorization.
      headers: { apikey: key, ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }), 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ topic: channelFor(cfg, tid), event: 'changed', payload: { v: version } }] }),
    });
    if (!res.ok) console.error('Realtime broadcast failed:', res.status, await res.text().catch(() => ''));
  } catch (e) {
    console.error('Realtime broadcast error:', e.message); // viewers still catch up by polling
  } finally { clearTimeout(timer); }
}

module.exports = { supabaseConfig, supabaseBroadcast, CHANNEL };
