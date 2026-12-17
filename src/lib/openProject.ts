import type { Project } from '../types';

/**
 * Where a request card takes the client. Old server-side drafts open on their project page:
 * the create flow cannot load a server draft (SUB-002 replaces drafts), so there is no "continue draft" link.
 */
export function projectPath(p: Pick<Project, 'id'>): string {
  return `/work/${encodeURIComponent(p.id)}`;
}
