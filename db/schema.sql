-- Run once as migration owner. Set the application role password separately.
begin;
create role labs_atlas_app login noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
create schema labs_atlas;
revoke all on schema labs_atlas from public;
grant usage on schema labs_atlas to labs_atlas_app;
create table labs_atlas.workspaces (
 workspace text primary key check(length(workspace)=64),
 version uuid not null,
 state jsonb not null,
 saved_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days'
);
create index on labs_atlas.workspaces(expires_at);

alter table labs_atlas.workspaces enable row level security;
create policy isolate_workspace on labs_atlas.workspaces for all to labs_atlas_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_atlas.workspaces to labs_atlas_app;
create table labs_atlas.rate_limits (
 bucket text primary key, hits integer not null default 1, created_at timestamptz not null default now()
);
alter table labs_atlas.rate_limits enable row level security;
create policy throttle on labs_atlas.rate_limits for all to labs_atlas_app using(true) with check(true);
grant select,insert,update on labs_atlas.rate_limits to labs_atlas_app;

create table labs_atlas.destinations (
 workspace text not null references labs_atlas.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_atlas.destinations enable row level security;
create policy isolate_workspace on labs_atlas.destinations for all to labs_atlas_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_atlas.destinations to labs_atlas_app;

create table labs_atlas.attractions (
 workspace text not null references labs_atlas.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_atlas.attractions enable row level security;
create policy isolate_workspace on labs_atlas.attractions for all to labs_atlas_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_atlas.attractions to labs_atlas_app;

create table labs_atlas.trips (
 workspace text not null references labs_atlas.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_atlas.trips enable row level security;
create policy isolate_workspace on labs_atlas.trips for all to labs_atlas_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_atlas.trips to labs_atlas_app;

create table labs_atlas.itineraries (
 workspace text not null references labs_atlas.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_atlas.itineraries enable row level security;
create policy isolate_workspace on labs_atlas.itineraries for all to labs_atlas_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_atlas.itineraries to labs_atlas_app;

create table labs_atlas.activities (
 workspace text not null references labs_atlas.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_atlas.activities enable row level security;
create policy isolate_workspace on labs_atlas.activities for all to labs_atlas_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_atlas.activities to labs_atlas_app;

create table labs_atlas.expenses (
 workspace text not null references labs_atlas.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_atlas.expenses enable row level security;
create policy isolate_workspace on labs_atlas.expenses for all to labs_atlas_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_atlas.expenses to labs_atlas_app;

create table labs_atlas.travelers (
 workspace text not null references labs_atlas.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_atlas.travelers enable row level security;
create policy isolate_workspace on labs_atlas.travelers for all to labs_atlas_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_atlas.travelers to labs_atlas_app;
commit;
