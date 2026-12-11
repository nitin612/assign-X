import type { Project } from '../types';

/** Where a request card should take the client: drafts reopen in the create flow. */
export function projectPath(p: Pick<Project, 'id' | 'status'>): string {
  const id = encodeURIComponent(p.id);
  return p.status === 'DRAFT' ? `/create?draft=${id}` : `/work/${id}`;
}
