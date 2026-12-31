create table if not exists case_records (
  id text primary key,
  modality text not null,
  pattern_id text not null,
  pattern_name text not null,
  difficulty text not null,
  version integer not null,
  status text not null,
  signal_hash text not null,
  answer_key text not null,
  answer_name text not null,
  key_findings jsonb not null,
  teaching_note text not null,
  pitfall text not null default '',
  physician_name text,
  physician_credentials text,
  explanation_text text,
  explanation_video_url text,
  explanation_file_name text,
  explanation_file_type text,
  explanation_file bytea,
  updated_at timestamptz not null default now()
);

create table if not exists case_reviews (
  id bigserial primary key,
  case_id text not null,
  case_version integer not null,
  reviewer_id text not null,
  reviewer_name text not null,
  reviewer_credentials text not null,
  decision text not null,
  comments text not null,
  created_at timestamptz not null default now()
);

create table if not exists reviewer_invites (
  id text primary key,
  code_hash text not null unique,
  reviewer_name text not null,
  reviewer_credentials text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);

create table if not exists review_sessions (
  token_hash text primary key,
  role text not null,
  invite_id text,
  expires_at timestamptz not null
);

create table if not exists review_log (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  actor text not null,
  action text not null,
  case_id text,
  detail text
);

create table if not exists app_settings (
  key text primary key,
  value text not null
);

insert into app_settings (key, value) values ('required_approvals', '1')
on conflict (key) do nothing;

insert into app_settings (key, value) values ('preview_mode', 'true')
on conflict (key) do nothing;
