-- Optional parcel boundary polygons (PostGIS Polygon 4326) plus coordinator
-- parcel update policy and least-privilege association member lookup.
ALTER TABLE parcels
  ADD COLUMN IF NOT EXISTS boundary geometry(Polygon, 4326);

CREATE INDEX IF NOT EXISTS parcels_boundary
  ON parcels USING gist(boundary)
  WHERE boundary IS NOT NULL;

CREATE POLICY parcels_update ON parcels
  FOR UPDATE
  USING (current_member_role(association_id) = 'coordinator')
  WITH CHECK (current_member_role(association_id) = 'coordinator');

GRANT UPDATE ON parcels TO chira_app;

-- Least-privilege lookup of members for the active tenant, strictly gated to
-- coordinators so chira_app never receives a direct SELECT grant on auth_users.
CREATE OR REPLACE FUNCTION association_members()
RETURNS TABLE(user_id text, name text, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT m.user_id, u.name, m.role
  FROM public.memberships m
  JOIN public.auth_users u ON u.id = m.user_id
  WHERE m.association_id = NULLIF(current_setting('chira.association_id', true), '')::uuid
    AND public.current_member_role(m.association_id) = 'coordinator'
  ORDER BY m.role ASC, u.name ASC
$$;

REVOKE ALL ON FUNCTION association_members() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION association_members() TO chira_app;
