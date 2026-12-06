-- Plant logins. Sessions and password hashes live in the same database as the ledger.
create table if not exists cmms_user (
  id text primary key,
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null,
  disabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists cmms_session (
  id text primary key,
  user_id text not null references cmms_user (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists cmms_login_attempt (
  email text not null,
  at timestamptz not null default now()
);

create index if not exists cmms_login_attempt_email_at on cmms_login_attempt (email, at);
