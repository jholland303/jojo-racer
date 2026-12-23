// Supabase project for optional logins (saving cars). Both values are public by design:
// the database is protected by row-level security (see site/setup/setup.sql and setup.html).
// Leave empty to run without logins (cars then stay in this browser).
export const SUPABASE_URL = 'https://mxrojdwogvjciavtzxht.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_80J4n8nINjhOv8D6gDYmfA_5ol-Qs1L';   // the anon / publishable key, never the service_role key
// Name of the AI designer's Supabase Edge Function (setup.html deploys it as car-chat).
export const AI_FUNCTION = 'smart-api';
// 3D scans (Scaniverse .glb files) are switched off for now: kids copy a car with 3 photos instead.
// The code is all still here. Set this to true to bring scans back, or add ?scan to the page address to try them.
export const SCAN_ON = false || new URLSearchParams(location.search).has('scan');
