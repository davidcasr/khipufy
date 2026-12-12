-- Deleting a repo, a scan or a workspace cascades through these columns.
create index evidence_repo_idx on public.evidence (repo_id);
create index evidence_workspace_idx on public.evidence (workspace_id);
create index edges_last_scan_idx on public.edges (last_scan_id);
create index nodes_last_scan_idx on public.nodes (last_scan_id);
create index model_usage_scan_idx on public.model_usage (scan_id);
create index node_chunks_node_idx on public.node_chunks (workspace_id, node_id);
create index workspaces_created_by_idx on public.workspaces (created_by);
