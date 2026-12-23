CREATE TABLE submissions (
  slot TEXT PRIMARY KEY NOT NULL CHECK (slot IN ('A','B')),
  submission_id TEXT NOT NULL UNIQUE,
  submitted_at TEXT NOT NULL,
  payload TEXT NOT NULL
);
