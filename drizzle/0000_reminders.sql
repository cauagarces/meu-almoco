CREATE TABLE reminders (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, due INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX by_due ON reminders(due);
--> statement-breakpoint
CREATE TABLE heartbeat (id INTEGER PRIMARY KEY, last INTEGER NOT NULL, previous INTEGER NOT NULL);
