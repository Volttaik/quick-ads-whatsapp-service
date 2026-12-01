-- WhatsApp rate-limits one pairing-code request per number, so the runtime must
-- remember when it last asked. Without this the code on the worker's screen was
-- re-requested on every reconnect, WhatsApp answered `429 rate-overlimit`, and
-- the code shown was never one it had issued.
ALTER TABLE whatsapp_accounts ADD COLUMN pairing_requested_at TEXT;
