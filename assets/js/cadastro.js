
// ==========================================
// FS INTELLIGENCE - CADASTRO DE USUÁRIOS
// ==========================================

const registerForm = document.getElementById("registerForm");
const registerMessage = document.getElementById("registerMessage");
const registerButton = document.getElementById("registerButton");

// Exibe mensagens na tela
function showRegisterMessage(message, type) {
    registerMessage.textContent = message;
    registerMessage.className = "register-message " + type;
}

// Validação e cadastro
registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const fullName = document.getElementById("fullName").value.trim();
    const companyName = document.getElementById("companyName").value.trim();
    const email = document.getElementById("email").value.trim().toLowerCase();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    // Validações básicas
    if (!fullName || !companyName || !email || !password || !confirmPassword) {
        showRegisterMessage("Preencha todos os campos.", "error");
        return;
    }

    if (fullName.length < 3) {
        showRegisterMessage("Digite o nome completo do responsável.", "error");
        return;
    }

    if (companyName.length < 2) {
        showRegisterMessage("Digite um nome válido para a empresa.", "error");
        return;
    }

    if (password.length < 8) {
        showRegisterMessage("A senha deve possuir pelo menos 8 caracteres.", "error");
        return;
    }

    if (password !== confirmPassword) {
        showRegisterMessage("As senhas não coincidem.", "error");
        return;
    }

    // Verifica se o Supabase foi carregado
    if (typeof db === "undefined" || !db.auth) {
        showRegisterMessage(
            "Erro de conexão com o Supabase. Verifique a configuração.",
            "error"
        );
        return;
    }

    // Estado do botão
    registerButton.disabled = true;
    registerButton.textContent = "Criando conta...";

    registerMessage.className = "register-message";
    registerMessage.textContent = "";

    try {
        // Cadastro no Supabase Auth
        const { data, error } = await db.auth.signUp({
            email: email,
            password: password,
            options: {
                data: {
                    full_name: fullName,
                    company_name: companyName
                }
            }
        });

        if (error) {
            throw error;
        }

        // Verifica se o cadastro retornou um usuário
        if (!data.user) {
            throw new Error("Não foi possível concluir o cadastro.");
        }

        // Caso a confirmação de e-mail esteja habilitada
        if (data.user && !data.session) {
            showRegisterMessage(
                "Cadastro iniciado! Verifique seu e-mail para confirmar sua conta. Depois, faça login na plataforma.",
                "success"
            );

            registerForm.reset();
            return;
        }

        // Cadastro concluído com sessão ativa
        showRegisterMessage(
            "Conta criada com sucesso! Redirecionando para o painel...",
            "success"
        );

        registerForm.reset();

        setTimeout(() => {
            window.location.href = "pages/dashboard.html";
        }, 1500);

    } catch (error) {
        console.error("Erro ao cadastrar usuário:", error);

        let message = "Não foi possível criar sua conta. Tente novamente.";

        if (error.message) {
            const errorMessage = error.message.toLowerCase();

            if (
                errorMessage.includes("already registered") ||
                errorMessage.includes("already been registered") ||
                errorMessage.includes("user already exists")
            ) {
                message = "Este e-mail já possui uma conta cadastrada.";
            } else if (errorMessage.includes("password")) {
                message = "A senha não atende aos requisitos de segurança.";
            } else if (errorMessage.includes("email")) {
                message = "Verifique se o e-mail informado é válido.";
            }
        }

        showRegisterMessage(message, "error");

    } finally {
        registerButton.disabled = false;
        registerButton.textContent = "Criar minha conta →";
    }
});
