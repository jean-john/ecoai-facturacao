// Ligação ao Supabase.
// Supabase → o seu projecto → Project Settings → API Keys (ou botão "Connect").
// A "publishable key" (sb_publishable_…) pode ficar pública: a segurança está nas regras da base de dados.
// NUNCA coloque aqui a secret key (sb_secret_…).
window.ECOAI_CONFIG = {
  supabaseUrl: "COLE_AQUI_O_PROJECT_URL",          // ex.: https://abcdefgh.supabase.co
  supabaseAnonKey: "COLE_AQUI_A_PUBLISHABLE_KEY"   // ex.: sb_publishable_xxxxxxxx
};
