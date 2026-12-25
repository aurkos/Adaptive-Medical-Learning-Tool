create table if not exists tester_feedback (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  rating integer not null check (rating between 1 and 5),
  role text not null,
  comment text not null,
  context text
);
