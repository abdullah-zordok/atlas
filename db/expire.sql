delete from labs_atlas.workspaces where expires_at<=now();
delete from labs_atlas.rate_limits where created_at < now()-interval '1 hour';
