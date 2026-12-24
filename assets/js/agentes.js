
document.addEventListener("DOMContentLoaded", async () => {
    // ==========================================
    // FS INTELLIGENCE - GERENCIAMENTO DE AGENTES
    // ==========================================

    const db = window.db;

    const $ = (id) => document.getElementById(id);

    if (!db) {
        console.error("Supabase não foi inicializado.");
        alert("Erro ao conectar com o banco de dados.");
        return;
    }

    let agents = [];
    let organizations = [];
    let currentUser = null;

    const el = {
        total: $("totalAgents"),
        active: $("activeAgents"),
        inactive: $("inactiveAgents"),
        counter: $("agentsCounter"),
        table: $("agentsTableBody"),
        empty: $("agentsEmpty"),

        search: $("agentSearch"),
        filter: $("agentStatusFilter"),

        modal: $("agentModal"),
        modalTitle: $("agentModalTitle"),
        form: $("agentForm"),
        formMessage: $("agentFormMessage"),

        id: $("agentId"),
        name: $("agentName"),
        organization: $("agentOrganization"),
        welcome: $("agentWelcome"),
        prompt: $("agentPrompt"),
        active: $("agentActive"),

        openButton: $("openAgentModal"),
        emptyButton: $("emptyCreateButton"),
        closeButton: $("closeAgentModal"),
        cancelButton: $("cancelAgentModal"),
        closeOverlay: $("closeAgentOverlay"),
        saveButton: $("saveAgentButton"),

        sidebar: $("sidebar"),
        sidebarToggle: $("sidebarToggle")
    };

    // ==========================================
    // UTILITÁRIOS
    // ==========================================

    function escapeHTML(value = "") {
        return String(value).replace(/[&<>"']/g, (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function showMessage(message, type = "success") {
        if (el.formMessage) {
            el.formMessage.textContent = message;
            el.formMessage.className =
                `agent-form-message ${type}`;
            el.formMessage.style.display = "block";
        } else {
            alert(message);
        }
    }

    function clearMessage() {
        if (!el.formMessage) return;

        el.formMessage.textContent = "";
        el.formMessage.style.display = "none";
    }

    function setLoading(loading) {
        if (!el.saveButton) return;

        el.saveButton.disabled = loading;
        el.saveButton.textContent = loading
            ? "Salvando..."
            : "Salvar agente";
    }

    function formatDate(date) {
        if (!date) return "Não informado";

        return new Date(date).toLocaleDateString("pt-BR");
    }

    function getOrganizationName(id) {
        const organization = organizations.find(
            (item) => item.id === id
        );

        return organization?.name || "Empresa não encontrada";
    }

    // ==========================================
    // AUTENTICAÇÃO
    // ==========================================

    async function checkAuthentication() {
        const { data, error } = await db.auth.getUser();

        if (error || !data.user) {
            window.location.href = "../login.html";
            return false;
        }

        currentUser = data.user;
        return true;
    }

    // ==========================================
    // CARREGAR EMPRESAS DO USUÁRIO
    // ==========================================

    async function loadOrganizations() {
        const { data: memberships, error } = await db
            .from("organization_members")
            .select("organization_id")
            .eq("user_id", currentUser.id);

        if (error) throw error;

        const ids = (memberships || []).map(
            (item) => item.organization_id
        );

        if (ids.length === 0) {
            organizations = [];
            renderOrganizationOptions();
            return;
        }

        const { data, error: organizationError } = await db
            .from("organizations")
            .select("id, name")
            .in("id", ids)
            .order("name");

        if (organizationError) throw organizationError;

        organizations = data || [];

        renderOrganizationOptions();
    }

    function renderOrganizationOptions(selectedId = "") {
        if (!el.organization) return;

        el.organization.innerHTML = `
            <option value="">Selecione uma empresa</option>
        `;

        organizations.forEach((organization) => {
            const option = document.createElement("option");

            option.value = organization.id;
            option.textContent = organization.name;

            if (organization.id === selectedId) {
                option.selected = true;
            }

            el.organization.appendChild(option);
        });
    }

    // ==========================================
    // CARREGAR AGENTES
    // ==========================================

    async function loadAgents() {
        try {
            const { data: memberships, error: membershipError } =
                await db
                    .from("organization_members")
                    .select("organization_id")
                    .eq("user_id", currentUser.id);

            if (membershipError) throw membershipError;

            const organizationIds = (memberships || []).map(
                (item) => item.organization_id
            );

            if (organizationIds.length === 0) {
                agents = [];
                renderAgents();
                updateStats();
                return;
            }

            const { data, error } = await db
                .from("agents")
                .select(`
                    id,
                    organization_id,
                    name,
                    system_prompt,
                    welcome_message,
                    is_active,
                    created_at
                `)
                .in("organization_id", organizationIds)
                .order("created_at", { ascending: false });

            if (error) throw error;

            agents = data || [];

            renderAgents();
            updateStats();

        } catch (error) {
            console.error("Erro ao carregar agentes:", error);

            showMessage(
                "Não foi possível carregar os agentes: " +
                error.message,
                "error"
            );
        }
    }

    // ==========================================
    // FILTROS
    // ==========================================

    function getFilteredAgents() {
        const search = (
            el.search?.value || ""
        ).trim().toLowerCase();

        const status = el.filter?.value || "all";

        return agents.filter((agent) => {
            const organizationName = getOrganizationName(
                agent.organization_id
            ).toLowerCase();

            const matchesSearch =
                agent.name.toLowerCase().includes(search) ||
                organizationName.includes(search);

            const matchesStatus =
                status === "all" ||
                (status === "active" && agent.is_active) ||
                (status === "inactive" && !agent.is_active);

            return matchesSearch && matchesStatus;
        });
    }

    // ==========================================
    // RENDERIZAR AGENTES
    // ==========================================

    function renderAgents() {
        if (!el.table) return;

        const filtered = getFilteredAgents();

        el.table.innerHTML = "";

        if (el.empty) {
            el.empty.style.display =
                filtered.length === 0 ? "flex" : "none";
        }

        filtered.forEach((agent) => {
            const row = document.createElement("tr");

            row.innerHTML = `
                <td>
                    <div class="agent-table-info">
                        <div class="agent-table-icon">✧</div>
                        <div>
                            <strong>${escapeHTML(agent.name)}</strong>
                            <small>Assistente inteligente</small>
                        </div>
                    </div>
                </td>

                <td>
                    ${escapeHTML(
                        getOrganizationName(agent.organization_id)
                    )}
                </td>

                <td>
                    <span class="agent-status-badge ${
                        agent.is_active ? "active" : "inactive"
                    }">
                        ${agent.is_active ? "Ativo" : "Inativo"}
                    </span>
                </td>

                <td>${formatDate(agent.created_at)}</td>

                <td>
                    <div class="agent-table-actions">
                        <button
                            type="button"
                            class="agent-action-button"
                            data-action="edit"
                            data-id="${agent.id}">
                            Editar
                        </button>

                        <button
                            type="button"
                            class="agent-action-button"
                            data-action="toggle"
                            data-id="${agent.id}">
                            ${agent.is_active ? "Desativar" : "Ativar"}
                        </button>

                        <button
                            type="button"
                            class="agent-action-button danger"
                            data-action="delete"
                            data-id="${agent.id}">
                            Excluir
                        </button>
                    </div>
                </td>
            `;

            el.table.appendChild(row);
        });
    }

    // ==========================================
    // ESTATÍSTICAS
    // ==========================================

    function updateStats() {
        const total = agents.length;

        const active = agents.filter(
            (agent) => agent.is_active
        ).length;

        const inactive = total - active;

        if (el.total) el.total.textContent = total;
        if (el.active) el.active.textContent = active;
        if (el.inactive) el.inactive.textContent = inactive;

        if (el.counter) {
            el.counter.textContent =
                `${total} ${total === 1 ? "agente" : "agentes"}`;
        }
    }

    // ==========================================
    // ABRIR E FECHAR MODAL
    // ==========================================

    function openModal(agent = null) {
        if (!el.modal || !el.form) return;

        el.form.reset();
        clearMessage();

        if (el.id) {
            el.id.value = agent?.id || "";
        }

        if (el.modalTitle) {
            el.modalTitle.textContent = agent
                ? "Editar agente"
                : "Criar novo agente";
        }

        if (agent) {
            el.name.value = agent.name || "";
            el.welcome.value = agent.welcome_message || "";
            el.prompt.value = agent.system_prompt || "";
            el.active.checked = agent.is_active;

            renderOrganizationOptions(agent.organization_id);
        } else {
            el.welcome.value = "Olá! Como posso ajudar?";
            el.prompt.value =
                "Você é um assistente útil. Responda com base nas informações fornecidas.";

            el.active.checked = true;
            renderOrganizationOptions();
        }

        el.modal.classList.add("active");
        el.modal.setAttribute("aria-hidden", "false");
    }

    function closeModal() {
        el.modal?.classList.remove("active");
        el.modal?.setAttribute("aria-hidden", "true");
        clearMessage();
    }

    // ==========================================
    // CRIAR AGENTE
    // ==========================================

    async function createAgent(agentData) {
        const { data, error } = await db
            .from("agents")
            .insert({
                organization_id: agentData.organization_id,
                name: agentData.name,
                welcome_message: agentData.welcome_message,
                system_prompt: agentData.system_prompt,
                is_active: agentData.is_active
            })
            .select()
            .single();

        if (error) throw error;

        return data;
    }

    // ==========================================
    // ATUALIZAR AGENTE
    // ==========================================

    async function updateAgent(id, agentData) {
        const { data, error } = await db
            .from("agents")
            .update({
                organization_id: agentData.organization_id,
                name: agentData.name,
                welcome_message: agentData.welcome_message,
                system_prompt: agentData.system_prompt,
                is_active: agentData.is_active
            })
            .eq("id", id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            throw new Error(
                "Agente não encontrado ou você não tem permissão para editá-lo."
            );
        }

        return data;
    }

    // ==========================================
    // SALVAR FORMULÁRIO
    // ==========================================

    el.form?.addEventListener("submit", async (event) => {
        event.preventDefault();

        clearMessage();

        const name = el.name.value.trim();
        const organizationId = el.organization.value;

        if (!name) {
            showMessage("Informe o nome do agente.", "error");
            el.name.focus();
            return;
        }

        if (!organizationId) {
            showMessage("Selecione uma empresa.", "error");
            el.organization.focus();
            return;
        }

        const agentData = {
            name,
            organization_id: organizationId,
            welcome_message: el.welcome.value.trim(),
            system_prompt: el.prompt.value.trim(),
            is_active: el.active.checked
        };

        const id = el.id.value;

        setLoading(true);

        try {
            if (id) {
                await updateAgent(id, agentData);
                alert("Agente atualizado com sucesso!");
            } else {
                await createAgent(agentData);
                alert("Agente criado com sucesso!");
            }

            closeModal();

            await loadAgents();

        } catch (error) {
            console.error("Erro ao salvar agente:", error);

            showMessage(
                "Erro ao salvar agente: " + error.message,
                "error"
            );

        } finally {
            setLoading(false);
        }
    });

    // ==========================================
    // EDITAR AGENTE
    // ==========================================

    function editAgent(id) {
        const agent = agents.find((item) => item.id === id);

        if (!agent) return;

        openModal(agent);
    }

    // ==========================================
    // ATIVAR / DESATIVAR
    // ==========================================

    async function toggleAgent(id) {
        const agent = agents.find((item) => item.id === id);

        if (!agent) return;

        const newStatus = !agent.is_active;

        try {
            const { error } = await db
                .from("agents")
                .update({
                    is_active: newStatus
                })
                .eq("id", id);

            if (error) throw error;

            alert(
                newStatus
                    ? "Agente ativado com sucesso!"
                    : "Agente desativado com sucesso!"
            );

            await loadAgents();

        } catch (error) {
            console.error("Erro ao alterar agente:", error);
            alert("Não foi possível alterar o status: " + error.message);
        }
    }

    // ==========================================
    // EXCLUIR AGENTE
    // ==========================================

    async function deleteAgent(id) {
        const agent = agents.find((item) => item.id === id);

        if (!agent) return;

        const confirmed = confirm(
            `Deseja realmente excluir o agente "${agent.name}"?\n\nEssa ação não poderá ser desfeita.`
        );

        if (!confirmed) return;

        try {
            const { data, error } = await db
                .from("agents")
                .delete()
                .eq("id", id)
                .select("id");

            if (error) throw error;

            if (!data || data.length === 0) {
                throw new Error(
                    "Nenhum agente foi excluído. Verifique suas permissões."
                );
            }

            alert("Agente excluído com sucesso!");

            await loadAgents();

        } catch (error) {
            console.error("Erro ao excluir agente:", error);
            alert("Erro ao excluir agente: " + error.message);
        }
    }

    // ==========================================
    // EVENTOS DA TABELA
    // ==========================================

    el.table?.addEventListener("click", (event) => {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const action = button.dataset.action;
        const id = button.dataset.id;

        if (action === "edit") editAgent(id);
        if (action === "toggle") toggleAgent(id);
        if (action === "delete") deleteAgent(id);
    });

    // ==========================================
    // EVENTOS DOS BOTÕES
    // ==========================================

    el.openButton?.addEventListener("click", () => {
        openModal();
    });

    el.emptyButton?.addEventListener("click", () => {
        openModal();
    });

    el.closeButton?.addEventListener("click", closeModal);
    el.cancelButton?.addEventListener("click", closeModal);
    el.closeOverlay?.addEventListener("click", closeModal);

    el.search?.addEventListener("input", renderAgents);
    el.filter?.addEventListener("change", renderAgents);

    // Fechar modal com ESC
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            closeModal();
        }
    });

    // ==========================================
    // MENU MOBILE
    // ==========================================

    el.sidebarToggle?.addEventListener("click", () => {
        el.sidebar?.classList.toggle("active");
    });

    // ==========================================
    // INICIALIZAÇÃO
    // ==========================================

    try {
        const authenticated = await checkAuthentication();

        if (!authenticated) return;

        await loadOrganizations();
        await loadAgents();

        console.log("FsAgente: página de agentes inicializada.");
        console.log("Empresas carregadas:", organizations.length);
        console.log("Agentes carregados:", agents.length);

    } catch (error) {
        console.error("Erro ao inicializar página:", error);
        alert("Erro ao iniciar a página: " + error.message);
    }
});
