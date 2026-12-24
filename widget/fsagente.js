
/* ==========================================
   FSAGENTE - WIDGET DE ATENDIMENTO
   Comunicação com backend
========================================== */

(() => {
    "use strict";

    const script = document.currentScript;

    if (!script) return;

    const agentKey = script.dataset.agent;
    const endpoint = script.dataset.endpoint;
    const companyName = script.dataset.name || "Assistente virtual";
    const welcomeMessage =
        script.dataset.welcome || "Olá! Como posso ajudar você hoje?";

    if (!agentKey || !endpoint) {
        console.error(
            "[FsAgente] Informe data-agent e data-endpoint."
        );
        return;
    }

    if (document.getElementById("fsagente-root")) {
        console.warn("[FsAgente] Widget já foi carregado.");
        return;
    }

    // ======================================
    // IDENTIFICADOR DO VISITANTE
    // ======================================

    function createId() {
        if (window.crypto?.randomUUID) {
            return window.crypto.randomUUID();
        }

        return "visitor-" + Date.now() + "-" +
            Math.random().toString(36).slice(2);
    }

    function getVisitorId() {
        const key = "fsagente_visitor_" + agentKey;

        try {
            let visitorId = localStorage.getItem(key);

            if (!visitorId) {
                visitorId = createId();
                localStorage.setItem(key, visitorId);
            }

            return visitorId;

        } catch {
            return createId();
        }
    }

    const visitorId = getVisitorId();

    // ======================================
    // ESTILOS
    // ======================================

    const style = document.createElement("link");

    style.rel = "stylesheet";
    style.href = new URL("./widget.css", script.src).href;

    document.head.appendChild(style);

    // ======================================
    // INTERFACE
    // ======================================

    const root = document.createElement("div");

    root.id = "fsagente-root";

    root.innerHTML = `
        <button
            class="fsa-launcher"
            type="button"
            aria-label="Abrir atendimento"
            aria-expanded="false"
            aria-controls="fsa-panel"
        >
            ✳
        </button>

        <section
            class="fsa-panel"
            id="fsa-panel"
            role="dialog"
            aria-label="Atendimento virtual"
            aria-modal="false"
            hidden
        >

            <header class="fsa-header">

                <div class="fsa-avatar">G</div>

                <div class="fsa-header-info">
                    <strong></strong>

                    <small>
                        <span class="fsa-online-dot"></span>
                        Assistente virtual
                    </small>
                </div>

                <button
                    class="fsa-close"
                    type="button"
                    aria-label="Fechar atendimento"
                >
                    ×
                </button>

            </header>

            <div
                class="fsa-messages"
                role="log"
                aria-live="polite"
                aria-relevant="additions"
            ></div>

            <form class="fsa-form">

                <input
                    type="text"
                    name="message"
                    placeholder="Digite sua mensagem..."
                    aria-label="Digite sua mensagem"
                    maxlength="4000"
                    autocomplete="off"
                    required
                >

                <button type="submit" aria-label="Enviar mensagem">
                    ➤
                </button>

            </form>

            <div class="fsa-footer">
                Atendimento inteligente por FsAgente
            </div>

        </section>
    `;

    document.body.appendChild(root);

    // ======================================
    // ELEMENTOS
    // ======================================

    const panel = root.querySelector(".fsa-panel");
    const launcher = root.querySelector(".fsa-launcher");
    const closeButton = root.querySelector(".fsa-close");

    const messages = root.querySelector(".fsa-messages");
    const form = root.querySelector(".fsa-form");

    const input = form.querySelector("input");
    const sendButton = form.querySelector("button");

    root.querySelector(".fsa-header-info strong").textContent =
        companyName;

    // ======================================
    // HISTÓRICO DA SESSÃO
    // ======================================

    const storageKey = "fsagente_history_" + agentKey;

    function saveHistory() {
        try {
            const history = Array.from(
                messages.querySelectorAll(".fsa-bubble")
            ).map(element => ({
                text: element.textContent,
                type: element.classList.contains("fsa-user")
                    ? "user"
                    : "bot"
            }));

            localStorage.setItem(
                storageKey,
                JSON.stringify(history.slice(-30))
            );

        } catch (error) {
            console.warn("[FsAgente] Não foi possível salvar histórico.", error);
        }
    }

    function loadHistory() {
        try {
            const history = JSON.parse(
                localStorage.getItem(storageKey) || "[]"
            );

            if (!Array.isArray(history) || history.length === 0) {
                addBubble(welcomeMessage, "bot", false);
                return;
            }

            history.forEach(item => {
                if (
                    typeof item.text === "string" &&
                    ["bot", "user"].includes(item.type)
                ) {
                    addBubble(item.text, item.type, false);
                }
            });

        } catch {
            addBubble(welcomeMessage, "bot", false);
        }
    }

    // ======================================
    // CONTROLES
    // ======================================

    function openPanel() {
        panel.hidden = false;
        launcher.setAttribute("aria-expanded", "true");
        input.focus();
        scrollMessages();
    }

    function closePanel() {
        panel.hidden = true;
        launcher.setAttribute("aria-expanded", "false");
        launcher.focus();
    }

    launcher.addEventListener("click", () => {
        if (panel.hidden) {
            openPanel();
        } else {
            closePanel();
        }
    });

    closeButton.addEventListener("click", closePanel);

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !panel.hidden) {
            closePanel();
        }
    });

    // ======================================
    // MENSAGENS
    // ======================================

    function scrollMessages() {
        messages.scrollTop = messages.scrollHeight;
    }

    function addBubble(text, type = "bot", save = true) {
        const row = document.createElement("div");

        row.className = `fsa-message-row ${type}`;

        const bubble = document.createElement("p");

        bubble.className = `fsa-bubble ${
            type === "user"
                ? "fsa-user"
                : type === "error"
                    ? "fsa-error"
                    : "fsa-bot"
        }`;

        // textContent impede execução de HTML enviado pelo usuário.
        bubble.textContent = text;

        row.appendChild(bubble);
        messages.appendChild(row);

        scrollMessages();

        if (save) saveHistory();

        return bubble;
    }

    function showTyping() {
        const row = document.createElement("div");

        row.className = "fsa-message-row bot";

        const bubble = document.createElement("div");

        bubble.className = "fsa-bubble fsa-bot fsa-typing";

        bubble.innerHTML = "<span></span><span></span><span></span>";

        row.appendChild(bubble);
        messages.appendChild(row);

        scrollMessages();

        return row;
    }


    // ======================================
    // ENVIAR MENSAGEM
    // ======================================

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const message = input.value.trim();

        if (!message || sendButton.disabled) return;

        addBubble(message, "user");
        input.value = "";

        sendButton.disabled = true;
        input.disabled = true;

        const typing = showTyping();

        try {
            const response = await fetch(endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    agentKey,
                    visitorId,
                    message
                })
            });

            let data;

            try {
                data = await response.json();
            } catch {
                throw new Error(
                    "O servidor retornou uma resposta inválida."
                );
            }

            if (!response.ok) {
                throw new Error(
                    data.error || "Não foi possível concluir o atendimento."
                );
            }

            const answer =
                typeof data.answer === "string" && data.answer.trim()
                    ? data.answer
                    : "Não consegui gerar uma resposta. Pode tentar novamente?";

            // Executa somente ações reconhecidas.
            if (Array.isArray(data.actions)) {
                for (const action of data.actions) {

                    if (action.type === "add_to_cart") {
                        const cartAPI = window.GORDE_CART_API;

                        if (!cartAPI) {
                            console.warn(
                                "[FsAgente] API do carrinho indisponível."
                            );
                            continue;
                        }

                        const result = cartAPI.addProduct(
                            action.product_id,
                            action.quantity
                        );

                        if (!result.success) {
                            addBubble(
                                result.message || "Não foi possível adicionar o produto.",
                                "bot"
                            );
                        }
                    }

                    if (action.type === "open_cart") {
                        window.GORDE_CART_API?.openCart();
                    }
                }
            }

            typing.remove();
            addBubble(answer, "bot");

        } catch (error) {
            console.error("[FsAgente] Erro no atendimento:", error);

            typing.remove();

            addBubble(
                error.message || "Não foi possível conectar ao assistente.",
                "error"
            );

        } finally {
            sendButton.disabled = false;
            input.disabled = false;
            input.focus();
        }
    });

    // ======================================
    // INICIALIZAÇÃO
    // ======================================

    loadHistory();

})();
