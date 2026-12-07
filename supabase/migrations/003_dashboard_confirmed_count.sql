-- Add confirmed_count to builder_dashboard_projects view so the Projects
-- grid can render the Confirmed / Unclear / Missing requirement bar directly
-- from the view without extra queries.

create or replace view builder_dashboard_projects as
select
  p.id            as project_id,
  p.builder_id,
  p.name,
  p.status        as project_status,
  p.client_id,
  c.name          as client_name,
  c.company       as client_company,
  p.created_at,
  p.updated_at,
  p.archived_at,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'unclear' and r.scope_outcome = 'active')   as unclear_count,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'missing' and r.scope_outcome = 'active')   as missing_count,
  (select count(*) from change_proposals cp
     where cp.project_id = p.id and cp.status = 'pending')                                  as pending_changes,
  (select count(*) from share_links sl
     where sl.project_id = p.id and sl.kind = 'questions'
       and sl.submitted_at is null and not sl.revoked)                                      as awaiting_client_answers,
  (select fb.version from final_briefs fb
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_version,
  (select fb.status from final_briefs fb
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_status,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'confirmed' and r.scope_outcome = 'active') as confirmed_count
from projects p
left join clients c on c.id = p.client_id;
