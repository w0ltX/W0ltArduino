-- W0ltArduino Cloud Classroom Tables
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  teacher_id TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  policy_json TEXT NOT NULL DEFAULT '{}',
  broadcast_snapshot TEXT,
  broadcast_version INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS class_members (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  user_id TEXT,
  display_name TEXT NOT NULL,
  school_no TEXT NOT NULL DEFAULT '',
  member_token TEXT NOT NULL UNIQUE,
  live_snapshot TEXT,
  assigned_snapshot TEXT,
  assigned_version INTEGER NOT NULL DEFAULT 0,
  last_seen INTEGER NOT NULL,
  joined_at INTEGER NOT NULL,
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_classes_code ON classes(code);
CREATE INDEX IF NOT EXISTS idx_class_members_class ON class_members(class_id, last_seen DESC);
