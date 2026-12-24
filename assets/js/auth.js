
// ==========================================
// FS INTELLIGENCE - AUTENTICAÇÃO
// ==========================================

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const loginButton = document.getElementById("loginButton");

function showMessage(message, type) {
    loginMessage.textContent = message;
    loginMessage.className = "login-message " + type;
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) {
        showMessage("Preencha todos os campos.", "error");
        return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Entrando...";

    try {
        const { data, error } = await db.auth.signInWithPassword({
            email,
            password
        });

        if (error) {
            throw error;
        }

        showMessage("Login realizado com sucesso!", "success");

        window.location.href = "pages/dashboard.html";

    } catch (error) {
        console.error("Erro no login:", error);

        showMessage(
            "Não foi possível entrar. Verifique seu e-mail e senha.",
            "error"
        );

    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Entrar na plataforma →";
    }
});
