-- Optional field-visit GPS capture (stored on inspection record, never in photo EXIF)
-- and immutable Ley 29733 producer consent log under forced RLS.
ALTER TABLE inspections
  ADD COLUMN IF NOT EXISTS captured_lat double precision
    CHECK (captured_lat IS NULL OR (captured_lat >= -90 AND captured_lat <= 90)),
  ADD COLUMN IF NOT EXISTS captured_lng double precision
    CHECK (captured_lng IS NULL OR (captured_lng >= -180 AND captured_lng <= 180)),
  ADD COLUMN IF NOT EXISTS captured_accuracy_m integer
    CHECK (captured_accuracy_m IS NULL OR captured_accuracy_m >= 0);

CREATE TABLE IF NOT EXISTS producer_consents (
  id uuid PRIMARY KEY,
  association_id uuid NOT NULL REFERENCES associations(id),
  parcel_id uuid NOT NULL,
  producer_name text NOT NULL CHECK (length(producer_name) BETWEEN 1 AND 120),
  consent_version text NOT NULL CHECK (length(consent_version) BETWEEN 1 AND 40),
  recorded_by text NOT NULL REFERENCES auth_users(id),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (association_id, parcel_id) REFERENCES parcels(association_id, id)
);

CREATE INDEX IF NOT EXISTS producer_consents_tenant
  ON producer_consents(association_id, parcel_id, accepted_at DESC);

ALTER TABLE producer_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE producer_consents FORCE ROW LEVEL SECURITY;

CREATE POLICY consents_read ON producer_consents
  FOR SELECT
  USING (
    current_member_role(association_id) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM parcels
      WHERE parcels.id = parcel_id AND parcels.association_id = producer_consents.association_id
    )
  );

CREATE POLICY consents_insert ON producer_consents
  FOR INSERT
  WITH CHECK (
    current_member_role(association_id) IS NOT NULL
    AND recorded_by = current_setting('chira.user_id', true)
    AND EXISTS (
      SELECT 1 FROM parcels
      WHERE parcels.id = parcel_id AND parcels.association_id = producer_consents.association_id
    )
  );

-- Append-only legal record: no UPDATE or DELETE grants.
GRANT SELECT, INSERT ON producer_consents TO chira_app;
