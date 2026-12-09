-- Operational follow-up lifecycle on reviews (inspections and photos remain immutable).
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS follow_up_status text NOT NULL DEFAULT 'open'
    CHECK (follow_up_status IN ('open', 'in_progress', 'resolved')),
  ADD COLUMN IF NOT EXISTS follow_up_notes text
    CHECK (follow_up_notes IS NULL OR length(follow_up_notes) <= 2000),
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz;

CREATE POLICY reviews_update ON reviews
  FOR UPDATE
  USING (current_member_role(association_id) = 'coordinator')
  WITH CHECK (current_member_role(association_id) = 'coordinator');

GRANT UPDATE (follow_up_status, follow_up_notes, resolved_at) ON reviews TO chira_app;
