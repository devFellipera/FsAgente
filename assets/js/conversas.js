
/* ==========================================
   FS INTELLIGENCE - CENTRAL DE CONVERSAS
========================================== */

document.addEventListener("DOMContentLoaded", iniciarConversas);

let conversationData = {
    organizations: [],
    agents: [],
    conversations: [],
    messages: []
};

let selectedConversationId = null;
let currentFilter = "all";
let currentUserId = null;

const conversationElements = {
    total: document.getElementById("totalConversations"),
    today: document.getElementById("todayConversations"),
    agents: document.getElementById("conversationAgents"),
    messages: document.getElementById("totalMessages"),

    search: document.getElementById("conversationSearch"),
    companyFilter: document.getElementById("conversationCompanyFilter"),
    agentFilter: document.getElementById("conversationAgentFilter"),

    list: document.getElementById("conversationList"),
    listEmpty: document.getElementById("conversationListEmpty"),
    counter: document.getElementById("conversationCounter"),

    chatEmpty: document.getElementById("conversationChatEmpty"),
    chatContent: document.getElementById("conversationChatContent"),

    contactAvatar: document.getElementById("conversationContactAvatar"),
    contactName: document.getElementById("conversationContactName"),
    contactDetails: document.getElementById("conversationContactDetails"),

    origin: document.getElementById("conversationOrigin"),

    detailCompany: document.getElementById("conversationDetailCompany"),
    detailAgent: document.getElementById("conversationDetailAgent"),
    detailDate: document.getElementById("conversationDetailDate"),

    messageList: document.getElementById("conversationMessages"),

    refresh: document.getElementById("refreshConversations"),
    logout: document.getElementById("logoutButton")
};


/* ==========================================
   INICIALIZAÇÃO
========================================== */

async function iniciarConversas() {

    if (!window.db) {
        console.error("Supabase não foi inicializado.");
        mostrarErroNaLista("Conexão com Supabase não encontrada.");
        return;
    }

    try {

        const { data: { user }, error } = await db.auth.getUser();

        if (error || !user) {
            window.location.href = "../login.html";
            return;
        }

        currentUserId = user.id;

        configurarEventos();

        if (typeof user.email === "string") {
            const userName = user.email.split("@")[0];

            const sidebarName = document.getElementById("sidebarUserName");

            if (sidebarName) {
                sidebarName.textContent = userName;
            }
        }

        await carregarConversas();

    } catch (error) {

        console.error("Erro ao iniciar conversas:", error);

        mostrarErroNaLista("Não foi possível iniciar a central de conversas.");

    }
}


/* ==========================================
   EVENTOS
========================================== */

function configurarEventos() {

    conversationElements.search?.addEventListener("input", renderizarLista);

    conversationElements.companyFilter?.addEventListener("change", () => {
        atualizarFiltroAgentes();
        renderizarLista();
    });

    conversationElements.agentFilter?.addEventListener("change", renderizarLista);

    conversationElements.refresh?.addEventListener("click", carregarConversas);

    document.querySelectorAll(".conversation-tab").forEach(button => {

        button.addEventListener("click", () => {

            document.querySelectorAll(".conversation-tab").forEach(tab => {
                tab.classList.remove("active");
            });

            button.classList.add("active");

            currentFilter = button.dataset.filter || "all";

            renderizarLista();

        });

    });

    conversationElements.logout?.addEventListener("click", async () => {

        const { error } = await db.auth.signOut();

        if (error) {
            console.error("Erro ao sair:", error);
            alert("Não foi possível encerrar a sessão.");
            return;
        }

        window.location.href = "../login.html";

    });

}


/* ==========================================
   CARREGAR CONVERSAS
========================================== */

async function carregarConversas() {

    const refreshButton = conversationElements.refresh;

    if (refreshButton) {
        refreshButton.disabled = true;
        refreshButton.textContent = "…";
    }

    try {

        // 1. Buscar empresas às quais o usuário pertence.

        const { data: memberships, error: membershipError } = await db
            .from("organization_members")
            .select("organization_id")
            .eq("user_id", currentUserId);

        if (membershipError) throw membershipError;

        const organizationIds = [
            ...new Set((memberships || []).map(item => item.organization_id))
        ];

        if (organizationIds.length === 0) {

            conversationData = {
                organizations: [],
                agents: [],
                conversations: [],
                messages: []
            };

            preencherFiltros();
            renderizarTudo();

            return;
        }


        // 2. Buscar empresas, agentes e conversas.

        const [organizationsResult, agentsResult, conversationsResult] =
            await Promise.all([

                db.from("organizations")
                    .select("id, name")
                    .in("id", organizationIds)
                    .order("name"),

                db.from("agents")
                    .select("id, organization_id, name, is_active")
                    .in("organization_id", organizationIds),

                db.from("conversations")
                    .select("id, organization_id, agent_id, visitor_id, origin, created_at")
                    .in("organization_id", organizationIds)
                    .order("created_at", { ascending: false })

            ]);

        if (organizationsResult.error) throw organizationsResult.error;
        if (agentsResult.error) throw agentsResult.error;
        if (conversationsResult.error) throw conversationsResult.error;

        const organizations = organizationsResult.data || [];
        const agents = agentsResult.data || [];
        const conversations = conversationsResult.data || [];


        // 3. Buscar mensagens das conversas encontradas.

        let messages = [];

        if (conversations.length > 0) {

            const conversationIds = conversations.map(item => item.id);

            const { data, error } = await db
                .from("messages")
                .select("id, conversation_id, role, content, created_at")
                .in("conversation_id", conversationIds)
                .order("created_at", { ascending: true });

            if (error) throw error;

            messages = data || [];

        }


        // 4. Atualizar os dados locais.

        conversationData = {
            organizations,
            agents,
            conversations,
            messages
        };

        preencherFiltros();
        renderizarTudo();

        // Se a conversa selecionada ainda existe, atualizar seu histórico.

        if (selectedConversationId) {

            const selected = conversations.find(
                item => item.id === selectedConversationId
            );

            if (selected) {
                renderizarChat(selected);
            } else {
                selectedConversationId = null;
                mostrarChatVazio();
            }

        }

    } catch (error) {

        console.error("Erro ao carregar conversas:", error);

        mostrarErroNaLista(
            "Erro ao carregar conversas. Verifique as permissões do Supabase."
        );

    } finally {

        if (refreshButton) {
            refreshButton.disabled = false;
            refreshButton.textContent = "↻";
        }

    }
}


/* ==========================================
   PREENCHER FILTROS
========================================== */

function preencherFiltros() {

    const companySelect = conversationElements.companyFilter;
    const agentSelect = conversationElements.agentFilter;

    const previousCompany = companySelect?.value || "";
    const previousAgent = agentSelect?.value || "";

    if (companySelect) {

        companySelect.innerHTML = "";

        companySelect.add(new Option("Todas as empresas", ""));

        conversationData.organizations.forEach(organization => {

            companySelect.add(
                new Option(organization.name, organization.id)
            );

        });

        companySelect.value = previousCompany;

    }

    atualizarFiltroAgentes(previousAgent);

}


function atualizarFiltroAgentes(previousAgent = "") {

    const agentSelect = conversationElements.agentFilter;

    if (!agentSelect) return;

    const organizationId = conversationElements.companyFilter?.value || "";

    const filteredAgents = conversationData.agents.filter(agent => {

        return !organizationId ||
            agent.organization_id === organizationId;

    });

    agentSelect.innerHTML = "";

    agentSelect.add(new Option("Todos os agentes", ""));

    filteredAgents.forEach(agent => {

        agentSelect.add(
            new Option(agent.name, agent.id)
        );

    });

    const agentExists = filteredAgents.some(
        agent => agent.id === previousAgent
    );

    agentSelect.value = agentExists ? previousAgent : "";

}


/* ==========================================
   RENDERIZAR TUDO
========================================== */

function renderizarTudo() {

    atualizarEstatisticas();
    renderizarLista();

}


/* ==========================================
   ESTATÍSTICAS
========================================== */

function atualizarEstatisticas() {

    const conversations = conversationData.conversations;
    const messages = conversationData.messages;

    const today = new Date().toDateString();

    const todayCount = conversations.filter(item => {

        return new Date(item.created_at).toDateString() === today;

    }).length;

    const involvedAgents = new Set(
        conversations.map(item => item.agent_id)
    );

    if (conversationElements.total) {
        conversationElements.total.textContent = conversations.length;
    }

    if (conversationElements.today) {
        conversationElements.today.textContent = todayCount;
    }

    if (conversationElements.agents) {
        conversationElements.agents.textContent = involvedAgents.size;
    }

    if (conversationElements.messages) {
        conversationElements.messages.textContent = messages.length;
    }

}


/* ==========================================
   FILTRAR CONVERSAS
========================================== */

function obterConversasFiltradas() {

    const search = (
        conversationElements.search?.value || ""
    ).trim().toLowerCase();

    const organizationId =
        conversationElements.companyFilter?.value || "";

    const agentId =
        conversationElements.agentFilter?.value || "";

    const today = new Date().toDateString();

    return conversationData.conversations.filter(conversation => {

        const organization = conversationData.organizations.find(
            item => item.id === conversation.organization_id
        );

        const agent = conversationData.agents.find(
            item => item.id === conversation.agent_id
        );

        const visitor = conversation.visitor_id || "Visitante";

        const matchesSearch =
            visitor.toLowerCase().includes(search) ||
            (organization?.name || "").toLowerCase().includes(search) ||
            (agent?.name || "").toLowerCase().includes(search);

        const matchesOrganization =
            !organizationId ||
            conversation.organization_id === organizationId;

        const matchesAgent =
            !agentId ||
            conversation.agent_id === agentId;

        const matchesToday =
            currentFilter !== "today" ||
            new Date(conversation.created_at).toDateString() === today;

        return matchesSearch &&
            matchesOrganization &&
            matchesAgent &&
            matchesToday;

    });

}


/* ==========================================
   RENDERIZAR LISTA
========================================== */

function renderizarLista() {

    const list = conversationElements.list;
    const empty = conversationElements.listEmpty;

    if (!list || !empty) return;

    const filtered = obterConversasFiltradas();

    list.innerHTML = "";

    empty.style.display = filtered.length === 0 ? "block" : "none";

    if (conversationElements.counter) {
        conversationElements.counter.textContent =
            `${filtered.length} ${filtered.length === 1 ? "conversa" : "conversas"}`;
    }

    filtered.forEach(conversation => {

        const organization = conversationData.organizations.find(
            item => item.id === conversation.organization_id
        );

        const agent = conversationData.agents.find(
            item => item.id === conversation.agent_id
        );

        const conversationMessages = conversationData.messages.filter(
            item => item.conversation_id === conversation.id
        );

        const lastMessage = conversationMessages[
            conversationMessages.length - 1
        ];

        const visitor = conversation.visitor_id || "Visitante";

        const button = document.createElement("button");

        button.type = "button";

        button.className = "conversation-list-item";

        button.dataset.id = conversation.id;

        if (conversation.id === selectedConversationId) {
            button.classList.add("active");
        }

        const avatar = document.createElement("div");
        avatar.className = "conversation-avatar";
        avatar.textContent = obterIniciais(visitor);

        const info = document.createElement("div");
        info.className = "conversation-list-info";

        const top = document.createElement("div");
        top.className = "conversation-list-top";

        const name = document.createElement("span");
        name.className = "conversation-list-name";
        name.textContent = visitor;

        const time = document.createElement("span");
        time.className = "conversation-list-time";
        time.textContent = formatarHorario(conversation.created_at);

        top.append(name, time);

        const preview = document.createElement("div");
        preview.className = "conversation-list-preview";

        preview.textContent = lastMessage
            ? `${lastMessage.role === "assistant" ? "IA: " : "Cliente: "}${lastMessage.content}`
            : "Nenhuma mensagem registrada";

        const company = document.createElement("span");
        company.className = "conversation-list-company";

        company.textContent =
            `${organization?.name || "Empresa"} • ${agent?.name || "Agente"}`;

        info.append(top, preview, company);

        button.append(avatar, info);

        button.addEventListener("click", () => {
            selecionarConversa(conversation.id);
        });

        list.appendChild(button);

    });

}


/* ==========================================
   SELECIONAR CONVERSA
========================================== */

function selecionarConversa(id) {

    selectedConversationId = id;

    const conversation = conversationData.conversations.find(
        item => item.id === id
    );

    if (!conversation) return;

    renderizarLista();
    renderizarChat(conversation);

}


/* ==========================================
   RENDERIZAR CHAT
========================================== */

function renderizarChat(conversation) {

    const organization = conversationData.organizations.find(
        item => item.id === conversation.organization_id
    );

    const agent = conversationData.agents.find(
        item => item.id === conversation.agent_id
    );

    const visitor = conversation.visitor_id || "Visitante";

    conversationElements.chatEmpty.style.display = "none";
    conversationElements.chatContent.style.display = "flex";

    conversationElements.contactAvatar.textContent =
        obterIniciais(visitor);

    conversationElements.contactName.textContent = visitor;

    conversationElements.contactDetails.textContent =
        agent?.name || "Agente não identificado";

    conversationElements.origin.textContent =
        conversation.origin || "Não informado";

    conversationElements.detailCompany.textContent =
        organization?.name || "Não identificada";

    conversationElements.detailAgent.textContent =
        agent?.name || "Não identificado";

    conversationElements.detailDate.textContent =
        formatarData(conversation.created_at);

    renderizarMensagens(conversation.id);

}


/* ==========================================
   RENDERIZAR MENSAGENS
========================================== */

function renderizarMensagens(conversationId) {

    const container = conversationElements.messageList;

    if (!container) return;

    container.innerHTML = "";

    const messages = conversationData.messages.filter(
        item => item.conversation_id === conversationId
    );

    if (messages.length === 0) {

        const empty = document.createElement("div");

        empty.className = "conversation-no-messages";

        empty.textContent = "Esta conversa ainda não possui mensagens.";

        container.appendChild(empty);

        return;
    }

    messages.forEach(message => {

        const wrapper = document.createElement("div");

        const role = ["user", "assistant", "system"].includes(message.role)
            ? message.role
            : "system";

        wrapper.className = `conversation-message ${role}`;

        const label = document.createElement("span");

        label.className = "conversation-message-label";

        label.textContent = role === "assistant"
            ? "AGENTE IA"
            : role === "user"
                ? "CLIENTE"
                : "SISTEMA";

        const bubble = document.createElement("div");

        bubble.className = "conversation-message-bubble";

        // textContent impede que mensagens sejam interpretadas como HTML.
        bubble.textContent = message.content || "";

        const time = document.createElement("span");

        time.className = "conversation-message-time";

        time.textContent = formatarHorario(message.created_at);

        wrapper.append(label, bubble, time);

        container.appendChild(wrapper);

    });

    // Rola para a última mensagem.
    container.scrollTop = container.scrollHeight;

}


/* ==========================================
   CHAT VAZIO
========================================== */

function mostrarChatVazio() {

    selectedConversationId = null;

    conversationElements.chatContent.style.display = "none";

    conversationElements.chatEmpty.style.display = "flex";

    renderizarLista();

}


/* ==========================================
   FORMATAÇÃO
========================================== */

function obterIniciais(value) {

    const text = String(value || "Visitante").trim();

    return text.substring(0, 2).toUpperCase();

}


function formatarHorario(value) {

    if (!value) return "--:--";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "--:--";

    return date.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
    });

}


function formatarData(value) {

    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "-";

    return date.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });

}


/* ==========================================
   ERROS
========================================== */

function mostrarErroNaLista(message) {

    if (!conversationElements.listEmpty) return;

    conversationElements.list.innerHTML = "";

    conversationElements.listEmpty.style.display = "block";

    const paragraph = conversationElements.listEmpty.querySelector("p");

    if (paragraph) {
        paragraph.textContent = message;
    }

}
