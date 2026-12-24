-- FsAgente: schema inicial multiempresa.
create extension if not exists pgcrypto;
create extension if not exists vector;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','member')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  public_key text not null unique default encode(gen_random_bytes(18), 'hex'),
  system_prompt text not null default 'Você é um assistente útil. Responda com base nas informações fornecidas.',
  welcome_message text not null default 'Olá! Como posso ajudar?',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  title text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  document_id uuid references public.knowledge_documents(id) on delete cascade,
  content text not null,
  embedding vector(1536),
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid not null references public.agents(id) on delete cascade,
  visitor_id text,
  origin text,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_allowed_origins (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  origin text not null,
  unique(agent_id, origin)
);

create index if not exists idx_agents_org on public.agents(organization_id);
create index if not exists idx_conversations_agent on public.conversations(agent_id, created_at desc);
create index if not exists idx_messages_conversation on public.messages(conversation_id, created_at);
create index if not exists idx_chunks_agent on public.knowledge_chunks(agent_id);

create or replace function public.is_org_member(target_org uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.organization_members m where m.organization_id = target_org and m.user_id = auth.uid()); $$;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.agents enable row level security;
alter table public.knowledge_documents enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.agent_allowed_origins enable row level security;

create policy "members can read organizations" on public.organizations for select to authenticated using (public.is_org_member(id));
create policy "members can read memberships" on public.organization_members for select to authenticated using (public.is_org_member(organization_id));
create policy "members manage agents" on public.agents for all to authenticated using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "members manage documents" on public.knowledge_documents for all to authenticated using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "members manage chunks" on public.knowledge_chunks for all to authenticated using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "members read conversations" on public.conversations for select to authenticated using (public.is_org_member(organization_id));
create policy "members read messages" on public.messages for select to authenticated using (exists (select 1 from public.conversations c where c.id = conversation_id and public.is_org_member(c.organization_id)));
create policy "members manage origins" on public.agent_allowed_origins for all to authenticated using (exists (select 1 from public.agents a where a.id = agent_id and public.is_org_member(a.organization_id))) with check (exists (select 1 from public.agents a where a.id = agent_id and public.is_org_member(a.organization_id)));

-- Nota: criação de organizações/membros e escrita pública de conversas serão feitas por funções
-- de backend com validação explícita. Não habilite acesso anônimo direto às tabelas.

-- FSAGENTE: reforço dos relacionamentos multiempresa

-- Garantir combinações únicas para os relacionamentos
ALTER TABLE public.agents
ADD CONSTRAINT agents_id_org_unique
UNIQUE (id, organization_id);

ALTER TABLE public.knowledge_documents
ADD CONSTRAINT documents_id_agent_org_unique
UNIQUE (id, agent_id, organization_id);

-- Documento deve pertencer ao mesmo agente e empresa
ALTER TABLE public.knowledge_documents
ADD CONSTRAINT documents_agent_org_fk
FOREIGN KEY (agent_id, organization_id)
REFERENCES public.agents (id, organization_id)
ON DELETE CASCADE;

-- Conhecimento deve pertencer ao mesmo agente e empresa
ALTER TABLE public.knowledge_chunks
ADD CONSTRAINT chunks_agent_org_fk
FOREIGN KEY (agent_id, organization_id)
REFERENCES public.agents (id, organization_id)
ON DELETE CASCADE;

-- Chunk deve apontar para um documento compatível
ALTER TABLE public.knowledge_chunks
ADD CONSTRAINT chunks_document_agent_org_fk
FOREIGN KEY (document_id, agent_id, organization_id)
REFERENCES public.knowledge_documents (id, agent_id, organization_id)
ON DELETE CASCADE;

-- Conversa deve pertencer ao agente da mesma empresa
ALTER TABLE public.conversations
ADD CONSTRAINT conversations_agent_org_fk
FOREIGN KEY (agent_id, organization_id)
REFERENCES public.agents (id, organization_id)
ON DELETE CASCADE;
