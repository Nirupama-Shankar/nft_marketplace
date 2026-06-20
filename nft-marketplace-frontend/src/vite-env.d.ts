/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ROYALTY_NFT_ADDRESS: string;
  readonly VITE_MARKETPLACE_ADDRESS: string;
  readonly VITE_API_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
