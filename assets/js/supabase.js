
// ==========================================
// FS INTELLIGENCE - CONEXÃO SUPABASE
// ==========================================

const SUPABASE_URL = "https://kogfznmxjjozhjqvmyjj.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_g0t3fOfDqozE1B3lZpGDgA_bHuRBYC1";

if (!window.supabase) {
    console.error("Biblioteca Supabase JS não foi carregada.");
} else {
    window.db = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
    );

    console.log("Supabase conectado com sucesso!");
}