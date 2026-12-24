/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_STUVVION_ENVIRONMENT: string;
  readonly VITE_STUVVION_API_BASE_URL: string;
  readonly VITE_NUVEI_OWN_CARD_FORM?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
