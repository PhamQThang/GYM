/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LOCAL_TRACKER?: 'true' | 'false';
  readonly VITE_PERSONAL_TRACKER_CLOUD?: 'true' | 'false';
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
