
/* ==========================================
   FS INTELLIGENCE - BASE DE CONHECIMENTO
========================================== */

document.addEventListener("DOMContentLoaded", () => {
    iniciarConhecimento();
});

let organizations = [];
let agents = [];
let documents = [];

const knowledgeElements = {
    totalDocuments: document.getElementById("totalDocuments"),
    totalContents: document.getElementById("totalContents"),
    linkedAgents: document.getElementById("linkedAgents"),

    search: document.getElementById("knowledgeSearch"),
    companyFilter: document.getElementById("knowledgeCompanyFilter"),
    agentFilter: document.getElementById("knowledgeAgentFilter"),

    table: document.getElementById("knowledgeTableBody"),
    empty: document.getElementById("knowledgeEmpty"),
    counter: document.getElementById("knowledgeCounter"),

    modal: document.getElementById("knowledgeModal"),
    form: document.getElementById("knowledgeForm"),

    id: document.getElementById("knowledgeId"),
    title: document.getElementById("knowledgeTitle"),
    organization: document.getElementById("knowledgeOrganization"),
    agent: document.getElementById("knowledgeAgent"),
    content: document.getElementById("knowledgeContent"),

    message: document.getElementById("knowledgeFormMessage"),
    saveButton: document.getElementById("saveKnowledgeButton"),

    openButton: document.getElementById("openKnowledgeModal"),
    emptyButton: document.getElementById("emptyKnowledgeButton"),

    closeOverlay: document.getElementById("closeKnowledgeOverlay"),
    closeButton: document.getElementById("closeKnowledgeModal"),
    cancelButton: document.getElementById("cancelKnowledgeModal")
};


/* ==========================================
   INICIALIZAÇÃO
========================================== */

async function iniciarConhecimento() {

    if (!window.db) {
        console.error("Supabase não foi inicializado.");
        mostrarMensagem("Conexão com Supabase não encontrada.", "error");
        return;
    }

    const { data: { user }, error } = await db.auth.getUser();

    if (error || !user) {
        window.location.href = "../login.html";
        return;
    }

    configurarEventos();

    await carregarDados();
}


/* ==========================================
   EVENTOS
========================================== */

function configurarEventos() {

    knowledgeElements.openButton?.addEventListener("click", abrirModal);

    knowledgeElements.emptyButton?.addEventListener("click", abrirModal);

    knowledgeElements.closeButton?.addEventListener("click", fecharModal);

    knowledgeElements.cancelButton?.addEventListener("click", fecharModal);

    knowledgeElements.closeOverlay?.addEventListener("click", fecharModal);

    knowledgeElements.form?.addEventListener("submit", salvarDocumento);

    knowledgeElements.search?.addEventListener("input", renderizarDocumentos);

    knowledgeElements.companyFilter?.addEventListener("change", () => {
        atualizarFiltroAgentes();
        renderizarDocumentos();
    });

    knowledgeElements.agentFilter?.addEventListener("change", renderizarDocumentos);

    knowledgeElements.organization?.addEventListener("change", atualizarAgentesDoFormulario);

    knowledgeElements.table?.addEventListener("click", (event) => {

        const button = event.target.closest("[data-action]");

        if (!button) return;

        const id = button.dataset.id;
        const action = button.dataset.action;

        if (action === "edit") {
            editarDocumento(id);
        }

        if (action === "delete") {
            excluirDocumento(id);
        }
    });
}


/* ==========================================
   CARREGAR DADOS
========================================== */

async function carregarDados() {

    try {

        const { data: memberships, error: membershipError } = await db
            .from("organization_members")
            .select("organization_id")
            .order("created_at", { ascending: true });

        if (membershipError) throw membershipError;

        const organizationIds = [
            ...new Set((memberships || []).map(item => item.organization_id))
        ];

        if (organizationIds.length === 0) {
            organizations = [];
            agents = [];
            documents = [];

            preencherEmpresas();
            preencherAgentes();
            atualizarFiltroAgentes();
            renderizarDocumentos();

            return;
        }

        const [organizationsResult, agentsResult, documentsResult] =
            await Promise.all([

                db.from("organizations")
                    .select("id, name")
                    .in("id", organizationIds)
                    .order("name"),

                db.from("agents")
                    .select("id, organization_id, name, is_active")
                    .in("organization_id", organizationIds)
                    .order("name"),

                db.from("knowledge_documents")
                    .select("id, organization_id, agent_id, title, content, created_at")
                    .in("organization_id", organizationIds)
                    .order("created_at", { ascending: false })

            ]);

        if (organizationsResult.error) throw organizationsResult.error;
        if (agentsResult.error) throw agentsResult.error;
        if (documentsResult.error) throw documentsResult.error;

        organizations = organizationsResult.data || [];
        agents = agentsResult.data || [];
        documents = documentsResult.data || [];

        preencherEmpresas();
        preencherAgentes();
        atualizarFiltroAgentes();
        renderizarDocumentos();

    } catch (error) {

        console.error("Erro ao carregar conhecimento:", error);

        mostrarMensagem(
            "Não foi possível carregar os dados. Verifique as permissões do Supabase.",
            "error"
        );
    }
}


/* ==========================================
   PREENCHER EMPRESAS
========================================== */

function preencherEmpresas() {

    const formulario = knowledgeElements.organization;
    const filtro = knowledgeElements.companyFilter;

    if (!formulario || !filtro) return;

    formulario.innerHTML = '<option value="">Selecione a empresa</option>';

    filtro.innerHTML = '<option value="">Todas as empresas</option>';

    organizations.forEach(organization => {

        formulario.add(new Option(organization.name, organization.id));

        filtro.add(new Option(organization.name, organization.id));

    });
}


/* ==========================================
   PREENCHER AGENTES
========================================== */

function preencherAgentes() {

    const select = knowledgeElements.agent;

    if (!select) return;

    select.innerHTML = '<option value="">Selecione o agente</option>';

    agents.forEach(agent => {

        const organization = organizations.find(
            item => item.id === agent.organization_id
        );

        const label = organization
            ? `${agent.name} — ${organization.name}`
            : agent.name;

        select.add(new Option(label, agent.id));

    });
}


/* ==========================================
   AGENTES DO FORMULÁRIO
========================================== */

function atualizarAgentesDoFormulario() {

    const organizationId = knowledgeElements.organization.value;

    const select = knowledgeElements.agent;

    select.innerHTML = '<option value="">Selecione o agente</option>';

    const filteredAgents = agents.filter(agent =>
        agent.organization_id === organizationId &&
        agent.is_active
    );

    filteredAgents.forEach(agent => {

        select.add(new Option(agent.name, agent.id));

    });
}


/* ==========================================
   FILTRO DE AGENTES
========================================== */

function atualizarFiltroAgentes() {

    const organizationId = knowledgeElements.companyFilter.value;

    const select = knowledgeElements.agentFilter;

    if (!select) return;

    const selectedAgent = select.value;

    select.innerHTML = '<option value="">Todos os agentes</option>';

    const filteredAgents = agents.filter(agent => {

        return !organizationId ||
            agent.organization_id === organizationId;

    });

    filteredAgents.forEach(agent => {

        select.add(new Option(agent.name, agent.id));

    });

    if (filteredAgents.some(agent => agent.id === selectedAgent)) {
        select.value = selectedAgent;
    }
}


/* ==========================================
   RENDERIZAR DOCUMENTOS
========================================== */

function renderizarDocumentos() {

    const search = (knowledgeElements.search?.value || "")
        .trim()
        .toLowerCase();

    const organizationId = knowledgeElements.companyFilter?.value || "";

    const agentId = knowledgeElements.agentFilter?.value || "";

    const filteredDocuments = documents.filter(document => {

        const organization = organizations.find(
            item => item.id === document.organization_id
        );

        const agent = agents.find(
            item => item.id === document.agent_id
        );

        const matchesSearch =
            document.title.toLowerCase().includes(search) ||
            document.content.toLowerCase().includes(search) ||
            (organization?.name || "").toLowerCase().includes(search) ||
            (agent?.name || "").toLowerCase().includes(search);

        const matchesOrganization =
            !organizationId ||
            document.organization_id === organizationId;

        const matchesAgent =
            !agentId ||
            document.agent_id === agentId;

        return matchesSearch && matchesOrganization && matchesAgent;

    });

    atualizarEstatisticas();

    if (!knowledgeElements.table) return;

    knowledgeElements.table.innerHTML = "";

    if (filteredDocuments.length === 0) {

        knowledgeElements.empty.style.display = "block";

        if (knowledgeElements.counter) {
            knowledgeElements.counter.textContent = "Nenhum documento encontrado.";
        }

        return;
    }

    knowledgeElements.empty.style.display = "none";

    filteredDocuments.forEach(document => {

        const organization = organizations.find(
            item => item.id === document.organization_id
        );

        const agent = agents.find(
            item => item.id === document.agent_id
        );

        const row = document.createElement("tr");

        const date = new Date(document.created_at).toLocaleDateString("pt-BR");

        const titleCell = document.createElement("td");

        const title = document.createElement("span");
        title.className = "knowledge-document-title";
        title.textContent = document.title;

        const subtitle = document.createElement("small");
        subtitle.className = "knowledge-document-subtitle";
        subtitle.textContent = `${document.content.length} caracteres`;

        titleCell.append(title, subtitle);

        const organizationCell = document.createElement("td");
        organizationCell.textContent = organization?.name || "Empresa não encontrada";

        const agentCell = document.createElement("td");

        const badge = document.createElement("span");
        badge.className = "knowledge-agent-badge";
        badge.textContent = agent?.name || "Agente não encontrado";

        agentCell.appendChild(badge);

        const dateCell = document.createElement("td");
        dateCell.textContent = date;

        const actionsCell = document.createElement("td");

        const actions = document.createElement("div");
        actions.className = "knowledge-actions";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.className = "knowledge-action-button";
        editButton.textContent = "Editar";
        editButton.dataset.action = "edit";
        editButton.dataset.id = document.id;

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "knowledge-action-button delete";
        deleteButton.textContent = "Excluir";
        deleteButton.dataset.action = "delete";
        deleteButton.dataset.id = document.id;

        actions.append(editButton, deleteButton);
        actionsCell.appendChild(actions);

        row.append(
            titleCell,
            organizationCell,
            agentCell,
            dateCell,
            actionsCell
        );

        knowledgeElements.table.appendChild(row);

    });

    if (knowledgeElements.counter) {
        knowledgeElements.counter.textContent =
            `Exibindo ${filteredDocuments.length} de ${documents.length} documentos.`;
    }
}


/* ==========================================
   ESTATÍSTICAS
========================================== */

function atualizarEstatisticas() {

    if (knowledgeElements.totalDocuments) {
        knowledgeElements.totalDocuments.textContent = documents.length;
    }

    if (knowledgeElements.totalContents) {

        const total = documents.filter(document =>
            document.content && document.content.trim().length > 0
        ).length;

        knowledgeElements.totalContents.textContent = total;
    }

    if (knowledgeElements.linkedAgents) {

        const linked = new Set(
            documents.map(document => document.agent_id)
        );

        knowledgeElements.linkedAgents.textContent = linked.size;
    }
}


/* ==========================================
   ABRIR MODAL
========================================== */

function abrirModal() {

    knowledgeElements.form?.reset();

    knowledgeElements.id.value = "";

    knowledgeElements.modal.classList.add("active");

    knowledgeElements.modal.setAttribute("aria-hidden", "false");

    knowledgeElements.message.className = "knowledge-form-message";
    knowledgeElements.message.textContent = "";

    knowledgeElements.saveButton.textContent = "Salvar documento";

    preencherEmpresas();
    preencherAgentes();

}


/* ==========================================
   FECHAR MODAL
========================================== */

function fecharModal() {

    knowledgeElements.modal.classList.remove("active");

    knowledgeElements.modal.setAttribute("aria-hidden", "true");

    knowledgeElements.form?.reset();

    knowledgeElements.id.value = "";

    knowledgeElements.message.className = "knowledge-form-message";
    knowledgeElements.message.textContent = "";
}


/* ==========================================
   SALVAR DOCUMENTO
========================================== */

async function salvarDocumento(event) {

    event.preventDefault();

    const id = knowledgeElements.id.value;

    const title = knowledgeElements.title.value.trim();

    const organizationId = knowledgeElements.organization.value;

    const agentId = knowledgeElements.agent.value;

    const content = knowledgeElements.content.value.trim();

    if (!title || !organizationId || !agentId || !content) {

        mostrarMensagem("Preencha todos os campos.", "error");

        return;
    }

    const agent = agents.find(item =>
        item.id === agentId &&
        item.organization_id === organizationId &&
        item.is_active
    );

    if (!agent) {

        mostrarMensagem(
            "Selecione um agente ativo pertencente à empresa escolhida.",
            "error"
        );

        return;
    }

    const payload = {
        title,
        organization_id: organizationId,
        agent_id: agentId,
        content
    };

    knowledgeElements.saveButton.disabled = true;
    knowledgeElements.saveButton.textContent = "Salvando...";

    try {

        let result;

        if (id) {

            result = await db
                .from("knowledge_documents")
                .update(payload)
                .eq("id", id)
                .eq("organization_id", organizationId)
                .select()
                .single();

        } else {

            result = await db
                .from("knowledge_documents")
                .insert(payload)
                .select()
                .single();

        }

        if (result.error) throw result.error;

        mostrarMensagem(
            id ? "Documento atualizado!" : "Documento cadastrado!",
            "success"
        );

        await carregarDados();

        fecharModal();

    } catch (error) {

        console.error("Erro ao salvar documento:", error);

        mostrarMensagem(
            "Erro ao salvar. Verifique as permissões e os dados do Supabase.",
            "error"
        );

    } finally {

        knowledgeElements.saveButton.disabled = false;
        knowledgeElements.saveButton.textContent = "Salvar documento";

    }
}


/* ==========================================
   EDITAR DOCUMENTO
========================================== */

function editarDocumento(id) {

    const document = documents.find(item => item.id === id);

    if (!document) return;

    abrirModal();

    knowledgeElements.id.value = document.id;

    knowledgeElements.title.value = document.title;

    knowledgeElements.organization.value = document.organization_id;

    atualizarAgentesDoFormulario();

    knowledgeElements.agent.value = document.agent_id;

    knowledgeElements.content.value = document.content;

    knowledgeElements.saveButton.textContent = "Atualizar documento";

}


/* ==========================================
   EXCLUIR DOCUMENTO
========================================== */

async function excluirDocumento(id) {

    const document = documents.find(item => item.id === id);

    if (!document) return;

    const confirmed = confirm(
        `Deseja realmente excluir o documento "${document.title}"?`
    );

    if (!confirmed) return;

    try {

        const { data, error } = await db
            .from("knowledge_documents")
            .delete()
            .eq("id", id)
            .select("id");

        if (error) throw error;

        if (!data || data.length === 0) {
            throw new Error("Documento não encontrado ou sem permissão para excluir.");
        }

        await carregarDados();

    } catch (error) {

        console.error("Erro ao excluir documento:", error);

        alert("Não foi possível excluir o documento.");

    }
}


/* ==========================================
   MENSAGENS
========================================== */

function mostrarMensagem(message, type = "error") {

    if (!knowledgeElements.message) return;

    knowledgeElements.message.textContent = message;

    knowledgeElements.message.className =
        `knowledge-form-message ${type}`;

}
