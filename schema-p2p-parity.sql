-- Add full P2P parity columns to classes & class_members
ALTER TABLE classes ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE classes ADD COLUMN task_text TEXT NOT NULL DEFAULT '';
ALTER TABLE classes ADD COLUMN timer_end INTEGER NOT NULL DEFAULT 0;

ALTER TABLE class_members ADD COLUMN hand_raised INTEGER NOT NULL DEFAULT 0;
ALTER TABLE class_members ADD COLUMN is_allowed INTEGER NOT NULL DEFAULT 1;
ALTER TABLE class_members ADD COLUMN grade INTEGER;
