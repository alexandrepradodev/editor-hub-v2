ALTER TABLE validations DROP CONSTRAINT IF EXISTS validations_tipo_check;
ALTER TABLE validations ADD CONSTRAINT validations_tipo_check 
  CHECK (tipo = ANY (ARRAY['criativo','lead_ml','vsl_squad','troca_squad']));