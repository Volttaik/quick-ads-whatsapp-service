-- Linking a WhatsApp account supports two methods: scanning a QR code, or
-- entering an eight-character pairing code on the phone. The worker supplies
-- the phone number up front so the runtime can request a pairing code instead
-- of a QR code for that account.

ALTER TABLE whatsapp_accounts ADD COLUMN pairing_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE whatsapp_accounts ADD COLUMN pairing_method TEXT NOT NULL DEFAULT 'qr';
ALTER TABLE whatsapp_accounts ADD COLUMN pairing_code TEXT NOT NULL DEFAULT '';
