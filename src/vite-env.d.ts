/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GEMINI_API_KEY: string;
  readonly VITE_CEREBRAS_API_KEY: string;
  readonly VITE_GROK_API_KEY: string;
  readonly VITE_OFFLINE_LLM_URL: string;
  readonly VITE_OFFLINE_LLM_MODEL: string;
  readonly VITE_OFFLINE_CEREBRAS_MODEL: string;
  readonly VITE_OFFLINE_GPT_MODEL: string;
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly GEMINI_API_KEY: string;
  readonly CEREBRAS_API_KEY: string;
  readonly GROK_API_KEY: string;
  readonly OFFLINE_LLM_URL: string;
  readonly OFFLINE_LLM_MODEL: string;
  readonly OFFLINE_CEREBRAS_MODEL: string;
  readonly OFFLINE_GPT_MODEL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

