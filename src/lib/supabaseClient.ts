import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

// Auth-free client: no LockManager, no localStorage token polling.
// Use this everywhere instead of the auto-generated client.
export const db = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);
