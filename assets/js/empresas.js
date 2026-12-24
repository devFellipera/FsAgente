
document.addEventListener("DOMContentLoaded", async () => {

    // =====================================================
    // CONFIGURAÇÃO
    // =====================================================

    const db = window.db;

    if (!db) {
        console.error("Supabase não inicializado.");
        alert("Erro ao conectar com o Supabase.");
        return;
    }

    const $ = (id) => document.getElementById(id);

    let companies = [];
    let companyToDelete = null;

    const elements = {
        tableBody: $("companiesTableBody"),
        empty: $("companiesEmpty"),
        modal: $("companyModal"),
        deleteModal: $("deleteModal"),
        form: $("companyForm"),

        search: $("companySearch"),
        statusFilter: $("statusFilter"),

        total: $("totalCompanies"),
        active: $("activeCompanies"),
        inactive: $("inactiveCompanies"),
        count: $("companiesCount"),

        companyId: $("companyId"),
        modalTitle: $("modalTitle"),
        name: $("companyName"),
        cnpj: $("companyCnpj"),
        segment: $("companySegment"),
        email: $("companyEmail"),
        phone: $("companyPhone"),
        address: $("companyAddress"),
        description: $("companyDescription"),
        status: $("companyStatus"),

        toastContainer: $("toastContainer"),
        confirmDelete: $("confirmDelete"),
        deleteCompanyName: $("deleteCompanyName"),

        newCompanyBtn: $("newCompanyBtn"),
        emptyNewCompanyBtn: $("emptyNewCompanyBtn"),
        closeModal: $("closeModal"),
        cancelModal: $("cancelModal"),
        cancelDelete: $("cancelDelete"),

        sidebar: $("sidebar"),
        sidebarToggle: $("sidebarToggle")
    };

    // =====================================================
    // UTILITÁRIOS
    // =====================================================

    function escapeHTML(value = "") {
        return String(value).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function formatCNPJ(value = "") {
        const digits = String(value)
            .replace(/\D/g, "")
            .slice(0, 14);

        return digits
            .replace(/^(\d{2})(\d)/, "$1.$2")
            .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
            .replace(/\.(\d{3})(\d)/, ".$1/$2")
            .replace(/(\d{4})(\d)/, "$1-$2");
    }

    function formatPhone(value = "") {
        const digits = String(value)
            .replace(/\D/g, "")
            .slice(0, 11);

        if (digits.length <= 10) {
            return digits
                .replace(/^(\d{2})(\d)/, "($1) $2")
                .replace(/(\d{4})(\d)/, "$1-$2");
        }

        return digits
            .replace(/^(\d{2})(\d)/, "($1) $2")
            .replace(/(\d{5})(\d)/, "$1-$2");
    }

    function showToast(message, type = "success") {
        if (!elements.toastContainer) {
            alert(message);
            return;
        }

        const toast = document.createElement("div");

        toast.className = `toast ${type}`;
        toast.textContent = message;

        elements.toastContainer.appendChild(toast);

        setTimeout(() => toast.remove(), 4000);
    }

    function setButtonLoading(button, loading, originalText) {
        if (!button) return;

        button.disabled = loading;
        button.textContent = loading ? "Aguarde..." : originalText;
    }

    function getStatusLabel(status) {
        return status === "inactive" ? "Inativa" : "Ativa";
    }

    function getErrorMessage(error) {
        return error?.message || "Erro desconhecido.";
    }

    // =====================================================
    // AUTENTICAÇÃO
    // =====================================================

    async function checkAuthentication() {
        try {
            const { data, error } = await db.auth.getUser();

            if (error || !data.user) {
                window.location.href = "../login.html";
                return null;
            }

            return data.user;

        } catch (error) {
            console.error("Erro de autenticação:", error);
            window.location.href = "../login.html";
            return null;
        }
    }

    // =====================================================
    // CARREGAR EMPRESAS
    // =====================================================

    async function loadCompanies() {
        try {
            const { data: authData, error: authError } =
                await db.auth.getUser();

            if (authError || !authData.user) {
                throw authError || new Error("Usuário não autenticado.");
            }

            const userId = authData.user.id;

            const { data: memberships, error: membershipError } =
                await db
                    .from("organization_members")
                    .select("organization_id")
                    .eq("user_id", userId);

            if (membershipError) throw membershipError;

            const organizationIds = (memberships || []).map(
                item => item.organization_id
            );

            if (organizationIds.length === 0) {
                companies = [];
                renderCompanies();
                updateStats();
                return;
            }

            const { data, error } = await db
                .from("organizations")
                .select("*")
                .in("id", organizationIds)
                .order("created_at", { ascending: false });

            if (error) throw error;

            companies = (data || []).map(company => ({
                id: company.id,
                name: company.name || "",
                cnpj: company.cnpj || "",
                segment: company.segment || "",
                email: company.email || "",
                phone: company.phone || "",
                address: company.address || "",
                description: company.description || "",
                status: company.status || "active",
                createdAt: company.created_at
            }));

            renderCompanies();
            updateStats();

        } catch (error) {
            console.error("Erro ao carregar empresas:", error);
            showToast(
                "Erro ao carregar empresas: " + getErrorMessage(error),
                "error"
            );
        }
    }

    // =====================================================
    // PESQUISA E FILTROS
    // =====================================================

    function getFilteredCompanies() {
        const search = elements.search?.value
            .trim()
            .toLowerCase() || "";

        const status = elements.statusFilter?.value || "all";

        return companies.filter(company => {
            const matchesSearch =
                company.name.toLowerCase().includes(search) ||
                company.cnpj.includes(search) ||
                company.email.toLowerCase().includes(search) ||
                company.segment.toLowerCase().includes(search);

            const matchesStatus =
                status === "all" || company.status === status;

            return matchesSearch && matchesStatus;
        });
    }

    // =====================================================
    // RENDERIZAR EMPRESAS
    // =====================================================

    function renderCompanies() {
        if (!elements.tableBody) return;

        const filtered = getFilteredCompanies();

        elements.tableBody.innerHTML = "";

        if (filtered.length === 0) {
            elements.empty?.classList.add("visible");
            return;
        }

        elements.empty?.classList.remove("visible");

        filtered.forEach(company => {
            const row = document.createElement("tr");

            row.innerHTML = `
                <td>
                    <div class="company-info">
                        <div class="company-avatar">
                            ${escapeHTML(company.name.charAt(0).toUpperCase())}
                        </div>

                        <div>
                            <strong class="company-name">
                                ${escapeHTML(company.name)}
                            </strong>

                            <small class="company-subtitle">
                                ${escapeHTML(company.email || "Sem e-mail")}
                            </small>
                        </div>
                    </div>
                </td>

                <td>
                    ${escapeHTML(
                        company.cnpj
                            ? formatCNPJ(company.cnpj)
                            : "Não informado"
                    )}
                </td>

                <td>
                    ${escapeHTML(company.segment || "Não informado")}
                </td>

                <td>
                    ${escapeHTML(
                        company.phone
                            ? formatPhone(company.phone)
                            : "Não informado"
                    )}
                </td>

                <td>
                    <span class="company-status-badge ${company.status}">
                        ${getStatusLabel(company.status)}
                    </span>
                </td>

                <td>
                    <div class="company-actions">

                        <button
                            type="button"
                            class="action-btn"
                            data-action="edit"
                            data-id="${escapeHTML(company.id)}"
                            title="Editar empresa">
                            ✎
                        </button>

                        <button
                            type="button"
                            class="action-btn"
                            data-action="toggle"
                            data-id="${escapeHTML(company.id)}"
                            title="${company.status === "active" ? "Desativar" : "Ativar"} empresa">
                            ${company.status === "active" ? "◉" : "○"}
                        </button>

                        <button
                            type="button"
                            class="action-btn delete"
                            data-action="delete"
                            data-id="${escapeHTML(company.id)}"
                            title="Excluir empresa">
                            ×
                        </button>

                    </div>
                </td>
            `;

            elements.tableBody.appendChild(row);
        });
    }

    // =====================================================
    // ESTATÍSTICAS
    // =====================================================

    function updateStats() {
        const total = companies.length;

        const active = companies.filter(
            company => company.status === "active"
        ).length;

        const inactive = companies.filter(
            company => company.status === "inactive"
        ).length;

        if (elements.total) {
            elements.total.textContent = total;
        }

        if (elements.active) {
            elements.active.textContent = active;
        }

        if (elements.inactive) {
            elements.inactive.textContent = inactive;
        }

        if (elements.count) {
            elements.count.textContent =
                `${total} ${total === 1 ? "empresa cadastrada" : "empresas cadastradas"}`;
        }
    }

    // =====================================================
    // ABRIR E FECHAR MODAL
    // =====================================================

    function openModal(company = null) {
        if (!elements.modal || !elements.form) return;

        elements.form.reset();

        elements.companyId.value = company?.id || "";

        if (elements.modalTitle) {
            elements.modalTitle.textContent = company
                ? "Editar empresa"
                : "Cadastrar empresa";
        }

        if (company) {
            elements.name.value = company.name;
            elements.cnpj.value = formatCNPJ(company.cnpj);
            elements.segment.value = company.segment;
            elements.email.value = company.email;
            elements.phone.value = formatPhone(company.phone);
            elements.address.value = company.address;
            elements.description.value = company.description;
            elements.status.value = company.status;
        } else {
            elements.status.value = "active";
        }

        elements.modal.classList.add("active");
    }

    function closeCompanyModal() {
        elements.modal?.classList.remove("active");
    }

    // =====================================================
    // CADASTRAR EMPRESA + PRIMEIRO AGENTE
    // =====================================================

    async function createCompany(companyData) {
        const { data, error } = await db.rpc(
            "create_organization_with_agent",
            {
                p_name: companyData.name,
                p_cnpj: companyData.cnpj || null,
                p_segment: companyData.segment || null,
                p_email: companyData.email || null,
                p_phone: companyData.phone || null,
                p_address: companyData.address || null,
                p_description: companyData.description || null
            }
        );

        if (error) throw error;

        if (!data || data.success !== true) {
            throw new Error(
                data?.message || "A criação da empresa não foi confirmada."
            );
        }

        if (!data.organization_id || !data.agent_id) {
            throw new Error(
                "A resposta do Supabase não confirmou a criação da empresa e do agente."
            );
        }

        return data;
    }

    // =====================================================
    // ATUALIZAR EMPRESA
    // =====================================================

    async function updateCompany(id, companyData) {
        const { error } = await db
            .from("organizations")
            .update({
                name: companyData.name,
                cnpj: companyData.cnpj || null,
                segment: companyData.segment || null,
                email: companyData.email || null,
                phone: companyData.phone || null,
                address: companyData.address || null,
                description: companyData.description || null,
                status: companyData.status
            })
            .eq("id", id);

        if (error) throw error;
    }

    // =====================================================
    // SALVAR FORMULÁRIO
    // =====================================================

    elements.form?.addEventListener("submit", async event => {
        event.preventDefault();

        if (!elements.form.reportValidity()) return;

        const button = elements.form.querySelector(
            'button[type="submit"]'
        );

        const originalText = button?.textContent || "Salvar empresa";

        const name = elements.name.value.trim();

        if (!name) {
            showToast("Informe o nome da empresa.", "error");
            elements.name.focus();
            return;
        }

        const cnpj = elements.cnpj.value.replace(/\D/g, "");

        if (cnpj && cnpj.length !== 14) {
            showToast("O CNPJ precisa ter 14 números.", "error");
            elements.cnpj.focus();
            return;
        }

        const companyData = {
            name,
            cnpj,
            segment: elements.segment.value,
            email: elements.email.value.trim(),
            phone: elements.phone.value.replace(/\D/g, ""),
            address: elements.address.value.trim(),
            description: elements.description.value.trim(),
            status: elements.status.value || "active"
        };

        setButtonLoading(button, true, originalText);

        try {
            const id = elements.companyId.value;

            if (id) {
                await updateCompany(id, companyData);

                showToast("Empresa atualizada com sucesso!");

            } else {
                const result = await createCompany(companyData);

                console.log("Empresa criada:", result.organization_id);
                console.log("Agente criado:", result.agent_id);

                showToast(
                    "Empresa e primeiro agente criados com sucesso!"
                );
            }

            closeCompanyModal();

            await loadCompanies();

        } catch (error) {
            console.error("Erro ao salvar empresa:", error);

            const message = getErrorMessage(error);

            if (
                message.toLowerCase().includes("unique") ||
                message.toLowerCase().includes("duplicate")
            ) {
                showToast("Este CNPJ já está cadastrado.", "error");
            } else {
                showToast("Erro ao salvar empresa: " + message, "error");
            }

        } finally {
            setButtonLoading(button, false, originalText);
        }
    });

    // =====================================================
    // EDITAR EMPRESA
    // =====================================================

    function editCompany(id) {
        const company = companies.find(item => item.id === id);

        if (!company) return;

        openModal(company);
    }

    // =====================================================
    // ATIVAR / DESATIVAR EMPRESA
    // =====================================================

    async function toggleCompany(id) {
        const company = companies.find(item => item.id === id);

        if (!company) return;

        const newStatus =
            company.status === "active" ? "inactive" : "active";

        try {
            const { error } = await db
                .from("organizations")
                .update({
                    status: newStatus
                })
                .eq("id", id);

            if (error) throw error;

            showToast(
                newStatus === "active"
                    ? "Empresa ativada com sucesso."
                    : "Empresa desativada com sucesso."
            );

            await loadCompanies();

        } catch (error) {
            console.error("Erro ao alterar status:", error);

            showToast(
                "Não foi possível alterar o status: " +
                getErrorMessage(error),
                "error"
            );
        }
    }

    // =====================================================
    // MODAL DE EXCLUSÃO
    // =====================================================

    function openDeleteModal(id) {
        const company = companies.find(item => item.id === id);

        if (!company) return;

        companyToDelete = id;

        if (elements.deleteCompanyName) {
            elements.deleteCompanyName.textContent = company.name;
        }

        elements.deleteModal?.classList.add("active");
    }

    function closeDeleteModal() {
        companyToDelete = null;
        elements.deleteModal?.classList.remove("active");
    }

    // =====================================================
    // EXCLUIR EMPRESA
    // =====================================================

  elements.confirmDelete?.addEventListener("click", async () => {
    if (!companyToDelete) return;

    const button = elements.confirmDelete;
    const originalText = button.textContent;

    button.disabled = true;
    button.textContent = "Excluindo...";

    try {
        const { data, error } = await db
            .from("organizations")
            .delete()
            .eq("id", companyToDelete)
            .select("id");

        if (error) throw error;

        if (!data || data.length === 0) {
            throw new Error(
                "Nenhuma empresa foi excluída. Verifique suas permissões."
            );
        }

        showToast("Empresa excluída com sucesso!");

        closeDeleteModal();

        await loadCompanies();

    } catch (error) {
        console.error("Erro ao excluir empresa:", error);

        showToast(
            "Erro ao excluir: " + error.message,
            "error"
        );

    } finally {
        button.disabled = false;
        button.textContent = originalText;
    }
});

    // =====================================================
    // EVENTOS DA TABELA
    // =====================================================

    elements.tableBody?.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");

        if (!button) return;

        const action = button.dataset.action;
        const id = button.dataset.id;

        if (action === "edit") {
            editCompany(id);
        }

        if (action === "toggle") {
            toggleCompany(id);
        }

        if (action === "delete") {
            openDeleteModal(id);
        }
    });

    // =====================================================
    // PESQUISA E FILTROS
    // =====================================================

    elements.search?.addEventListener("input", renderCompanies);

    elements.statusFilter?.addEventListener(
        "change",
        renderCompanies
    );

    // =====================================================
    // BOTÕES
    // =====================================================

    elements.newCompanyBtn?.addEventListener("click", () => {
        openModal();
    });

    elements.emptyNewCompanyBtn?.addEventListener("click", () => {
        openModal();
    });

    elements.closeModal?.addEventListener(
        "click",
        closeCompanyModal
    );

    elements.cancelModal?.addEventListener(
        "click",
        closeCompanyModal
    );

    elements.cancelDelete?.addEventListener(
        "click",
        closeDeleteModal
    );

    // Fechar clicando fora do modal

    elements.modal?.addEventListener("click", event => {
        if (event.target === elements.modal) {
            closeCompanyModal();
        }
    });

    elements.deleteModal?.addEventListener("click", event => {
        if (event.target === elements.deleteModal) {
            closeDeleteModal();
        }
    });

    // Fechar com ESC

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeCompanyModal();
            closeDeleteModal();
        }
    });

    // =====================================================
    // MÁSCARAS
    // =====================================================

    elements.cnpj?.addEventListener("input", () => {
        elements.cnpj.value = formatCNPJ(elements.cnpj.value);
    });

    elements.phone?.addEventListener("input", () => {
        elements.phone.value = formatPhone(elements.phone.value);
    });

    // =====================================================
    // MENU MOBILE
    // =====================================================

    elements.sidebarToggle?.addEventListener("click", () => {
        elements.sidebar?.classList.toggle("active");
    });

    // =====================================================
    // INICIALIZAÇÃO
    // =====================================================

    const user = await checkAuthentication();

    if (!user) return;

    await loadCompanies();

});
