ALTER TABLE validations ADD COLUMN IF NOT EXISTS investimento numeric DEFAULT 0;
ALTER TABLE validations ADD COLUMN IF NOT EXISTS roas numeric DEFAULT 0;