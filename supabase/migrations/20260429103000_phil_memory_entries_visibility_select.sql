-- Enforce phil_memory_entries.visibility on SELECT so teammates cannot read
-- private or admins-only rows (e.g. salaries). Previously any nonprofit_team member
-- could SELECT all rows for the org.

DROP POLICY IF EXISTS "Team can read phil memory entries" ON public.phil_memory_entries;

CREATE POLICY "Team can read phil memory entries"
ON public.phil_memory_entries
FOR SELECT
USING (
  nonprofit_id IN (
    SELECT nt.nonprofit_id
    FROM public.nonprofit_team nt
    WHERE nt.profile_id = auth.uid()
  )
  AND (
    visibility = 'team'
    OR (
      visibility = 'admins'
      AND EXISTS (
        SELECT 1
        FROM public.nonprofit_team nt
        WHERE nt.nonprofit_id = phil_memory_entries.nonprofit_id
          AND nt.profile_id = auth.uid()
          AND nt.role IN ('owner', 'admin', 'executive_director')
      )
    )
    OR (
      visibility = 'private'
      AND (
        phil_memory_entries.profile_id = auth.uid()
        OR (
          phil_memory_entries.profile_id IS NULL
          AND EXISTS (
            SELECT 1
            FROM public.nonprofit_team nt
            WHERE nt.nonprofit_id = phil_memory_entries.nonprofit_id
              AND nt.profile_id = auth.uid()
              AND nt.role IN ('owner', 'admin', 'executive_director')
          )
        )
      )
    )
  )
);
