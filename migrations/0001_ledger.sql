-- Shared plant ledger. One row holds the whole desk as JSON so reads stay simple.
-- Writes take a row lock (select ... for update) so two people cannot both
-- spend the last part. A hosted Postgres and the local file database use this
-- same file.
create table if not exists cmms_ledger (
  id integer primary key,
  revision bigint not null,
  customized boolean not null default false,
  doc jsonb not null,
  constraint cmms_ledger_one_row check (id = 1)
);
