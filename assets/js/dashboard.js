
/* ==========================================
   FS INTELLIGENCE - DASHBOARD
   Integração com Supabase
========================================== */

document.addEventListener("DOMContentLoaded", async () => {

    const db = window.db;

    if (!db) {
        console.error("Supabase não foi inicializado.");
        return;
    }

    // ======================================
    // ELEMENTOS
    // ======================================

    const sidebar = document.getElementById("sidebar");
    const toggle = document.getElementById("sidebarToggle");
    const logoutButton = document.getElementById("logoutButton");

    const totalCompanies = document.getElementById("totalCompanies");
    const totalActiveAgents = document.getElementById("totalActiveAgents");
    const totalConversations = document.getElementById("totalConversations");

    const companyList = document.getElementById("dashboardCompanyList");
    const agentsTable = document.getElementById("dashboardAgentsTable");

    // ======================================
    // MENU RESPONSIVO
    // ======================================

    if (sidebar && toggle) {

        toggle.addEventListener("click", () => {
            sidebar.classList.toggle("open");
        });

        document.addEventListener("click", event => {

            if (
                window.innerWidth <= 900 &&
                sidebar.classList.contains("open") &&
                !sidebar.contains(event.target) &&
                !toggle.contains(event.target)
            ) {
                sidebar.classList.remove("open");
            }

        });

    }

    // ======================================
    // SAIR DA CONTA
    // ======================================

    if (logoutButton) {

        logoutButton.addEventListener("click", async () => {

            const { error } = await db.auth.signOut();

            if (error) {
                console.error("Erro ao sair:", error);
                alert("Não foi possível encerrar a sessão.");
                return;
            }

            window.location.href = "../login.html";

        });

    }

    // ======================================
    // FUNÇÕES AUXILIARES
    // ======================================

    function setText(element, value) {
        if (element) {
            element.textContent = value;
        }
    }

    function showError(element, message) {

        if (!element) return;

        element.textContent = message;

    }

    function formatDate(date) {

        if (!date) return "Data não disponível";

        return new Date(date).toLocaleDateString("pt-BR");

    }

    // ======================================
    // AUTENTICAÇÃO
    // ======================================

    try {

        const { data: sessionData, error: sessionError } =
            await db.auth.getSession();

        if (sessionError) throw sessionError;

        const user = sessionData.session?.user;

        if (!user) {
            window.location.href = "../login.html";
            return;
        }

        const userName =
            user.user_metadata?.name ||
            user.user_metadata?.full_name ||
            user.email?.split("@")[0] ||
            "Administrador";

        setText(
            document.getElementById("dashboardUserName"),
            userName
        );

        setText(
            document.getElementById("dashboardUserEmail"),
            user.email || "Conta autenticada"
        );

        // ======================================
        // BUSCAR ASSOCIAÇÕES DO USUÁRIO
        // ======================================

        const { data: memberships, error: membershipsError } =
            await db
                .from("organization_members")
                .select("organization_id, role")
                .eq("user_id", user.id);

        if (membershipsError) throw membershipsError;

        const organizationIds = [
            ...new Set(
                (memberships || []).map(item => item.organization_id)
            )
        ];

        // ======================================
        // BUSCAR EMPRESAS
        // ======================================

        let companies = [];

        if (organizationIds.length > 0) {

            const { data, error } = await db
                .from("organizations")
                .select("id, name, created_at")
                .in("id", organizationIds)
                .order("created_at", { ascending: false });

            if (error) throw error;

            companies = data || [];

        }

        setText(totalCompanies, companies.length);

        // ======================================
        // LISTAR EMPRESAS NA TELA
        // ======================================

        if (companyList) {

            companyList.innerHTML = "";

            if (companies.length === 0) {

                const empty = document.createElement("div");
                empty.className = "activity-empty";

                const message = document.createElement("p");
                message.textContent = "Nenhuma empresa cadastrada.";

                empty.appendChild(message);
                companyList.appendChild(empty);

            } else {

                companies.forEach(company => {

                    const row = document.createElement("div");
                    row.className = "company-row";

                    const avatar = document.createElement("div");
                    avatar.className = "company-avatar company-red";
                    avatar.textContent = company.name.charAt(0).toUpperCase();

                    const details = document.createElement("div");
                    details.className = "company-details";

                    const name = document.createElement("strong");
                    name.textContent = company.name;

                    const date = document.createElement("span");
                    date.textContent = "Cadastrada em " + formatDate(company.created_at);

                    details.append(name, date);

                    const status = document.createElement("span");
                    status.className = "company-status";
                    status.textContent = "Cadastrada";

                    row.append(avatar, details, status);

                    companyList.appendChild(row);

                });

            }

        }

        // ======================================
        // BUSCAR AGENTES
        // ======================================

        let agents = [];

        if (organizationIds.length > 0) {

            const { data, error } = await db
                .from("agents")
                .select("id, organization_id, name, is_active, created_at")
                .in("organization_id", organizationIds)
                .order("created_at", { ascending: false });

            if (error) throw error;

            agents = data || [];

        }

        const activeAgents = agents.filter(agent => agent.is_active);

        setText(totalActiveAgents, activeAgents.length);

        // ======================================
        // BUSCAR CONVERSAS
        // ======================================

        let conversations = [];

        if (organizationIds.length > 0) {

            const { data, error } = await db
                .from("conversations")
                .select("id, organization_id, agent_id, created_at")
                .in("organization_id", organizationIds);

            if (error) throw error;

            conversations = data || [];

        }

        setText(totalConversations, conversations.length);

        // ======================================
        // TABELA DE AGENTES
        // ======================================

        if (agentsTable) {

            agentsTable.innerHTML = "";

            if (agents.length === 0) {

                const row = document.createElement("tr");
                const cell = document.createElement("td");

                cell.colSpan = 5;
                cell.textContent = "Nenhum agente cadastrado.";

                row.appendChild(cell);
                agentsTable.appendChild(row);

            } else {

                agents.forEach(agent => {

                    const company = companies.find(
                        item => item.id === agent.organization_id
                    );

                    const agentConversations = conversations.filter(
                        item => item.agent_id === agent.id
                    ).length;

                    const row = document.createElement("tr");

                    const agentCell = document.createElement("td");
                    const agentInfo = document.createElement("div");
                    agentInfo.className = "table-agent";

                    const icon = document.createElement("div");
                    icon.className = "agent-table-icon";
                    icon.textContent = agent.name.charAt(0).toUpperCase();

                    const name = document.createElement("strong");
                    name.textContent = agent.name;

                    agentInfo.append(icon, name);
                    agentCell.appendChild(agentInfo);

                    const companyCell = document.createElement("td");
                    companyCell.textContent = company?.name || "Empresa não encontrada";

                    const statusCell = document.createElement("td");
                    const status = document.createElement("span");

                    status.className = "agent-status";
                    status.textContent = agent.is_active ? "Ativo" : "Inativo";

                    statusCell.appendChild(status);

                    const conversationsCell = document.createElement("td");
                    conversationsCell.textContent = agentConversations;

                    const actionCell = document.createElement("td");
                    const link = document.createElement("a");

                    link.href = "agentes.html";
                    link.className = "table-action";
                    link.textContent = "Gerenciar";

                    actionCell.appendChild(link);

                    row.append(
                        agentCell,
                        companyCell,
                        statusCell,
                        conversationsCell,
                        actionCell
                    );

                    agentsTable.appendChild(row);

                });

            }

        }

        // ======================================
        // GRÁFICO: ÚLTIMOS DIAS
        // ======================================

        const chartPeriod = document.getElementById("chartPeriod");

        if (chartPeriod) {
            chartPeriod.addEventListener("change", () => {
                carregarGrafico(conversations);
            });
        }

        carregarGrafico(conversations);

        // ======================================
        // GRÁFICO
        // ======================================

        function carregarGrafico(allConversations) {

            const chartBars = document.getElementById("chartBars");
            const chartEmpty = document.getElementById("chartEmpty");
            const chartLabels = document.getElementById("chartLabels");

            if (!chartBars || !chartEmpty || !chartLabels) return;

            const period = Number(chartPeriod?.value || 7);
            const days = [];

            for (let i = period - 1; i >= 0; i--) {

                const date = new Date();
                date.setHours(0, 0, 0, 0);
                date.setDate(date.getDate() - i);

                const key = date.toISOString().slice(0, 10);

                const count = allConversations.filter(conversation => {
                    const created = new Date(conversation.created_at);
                    return created.toISOString().slice(0, 10) === key;
                }).length;

                days.push({
                    date,
                    count
                });

            }

            const total = days.reduce((sum, day) => sum + day.count, 0);

            chartBars.innerHTML = "";
            chartLabels.innerHTML = "";

            if (total === 0) {

                chartBars.hidden = true;
                chartEmpty.hidden = false;
                return;

            }

            chartEmpty.hidden = true;
            chartBars.hidden = false;

            const max = Math.max(...days.map(day => day.count), 1);

            days.forEach(day => {

                const bar = document.createElement("div");
                bar.style.height = `${Math.max((day.count / max) * 100, 3)}%`;
                bar.title = `${day.count} conversas`;

                chartBars.appendChild(bar);

                const label = document.createElement("span");

                label.textContent = period === 7
                    ? day.date.toLocaleDateString("pt-BR", { weekday: "short" })
                    : day.date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

                chartLabels.appendChild(label);

            });

        }

    } catch (error) {

        console.error("Erro ao carregar Dashboard:", error);

        showError(
            companyList,
            "Erro ao carregar empresas: " + error.message
        );

        showError(
            agentsTable,
            "Erro ao carregar agentes: " + error.message
        );

    }

});
