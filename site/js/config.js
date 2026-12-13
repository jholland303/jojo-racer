// Supabase project for optional logins (saving cars). Both values are public by design:
// the database is protected by row-level security (see site/setup/setup.sql and setup.html).
// Leave empty to run without logins (cars then stay in this browser).
export const SUPABASE_URL = '';
export const SUPABASE_KEY = '';   // the anon / publishable key, never the service_role key
