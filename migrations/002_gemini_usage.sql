create table if not exists gemini_usage (
  day date primary key,
  requests integer not null default 0
);
