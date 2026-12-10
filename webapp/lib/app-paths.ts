// App URLs used by both pages and server actions. They keep the prototype's query-string form.

export function agentHref(agentId: string): string {
  return `/app/agent?id=${encodeURIComponent(agentId)}`;
}

export function newVersionHref(agentId: string): string {
  return `/app/new-version?agent=${encodeURIComponent(agentId)}`;
}

export function newTestHref(versionId: string): string {
  return `/app/new-test?version=${encodeURIComponent(versionId)}`;
}
