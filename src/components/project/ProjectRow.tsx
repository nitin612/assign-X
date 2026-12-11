/* One request as a table row (My Work, list view). Real fields only. */
import React from 'react';
import type { Project, ProjectStatus } from '../../types';
import { ProgressBar } from '../common/ProgressBar';
import { ProjectStatusBadge } from '../common/LoadStates';
import { useNavigation } from '../../context/NavigationContext';
import { projectPath } from '../../lib/openProject';
import { categoryLabel, describeTimeline, formatDate, formatMoney, relativeTime } from '../../services';
import { ChevronRight, ShieldCheck, Trash2 } from 'lucide-react';

interface ProjectRowProps {
  project: Project;
  /** Defaults to opening the request (drafts reopen in the create flow). */
  onOpen?: (project: Project) => void;
  /** Shown for drafts only. */
  onDelete?: (project: Project) => void;
  deleting?: boolean;
}

/** Where a request is in its life, from its status only. */
const STAGE: Record<ProjectStatus, number> = {
  DRAFT: 0,
  UNDER_REVIEW: 1,
  AWAITING_QUOTE: 1,
  AWAITING_PAYMENT: 2,
  IN_PROGRESS: 3,
  IN_REVIEW: 3,
  REVISION_REQUESTED: 3,
  DELIVERED: 4,
  COMPLETED: 5,
  CANCELLED: 0,
};
const STAGE_COUNT = 5;

export const ProjectRow: React.FC<ProjectRowProps> = ({ project, onOpen, onDelete, deleting = false }) => {
  const { navigate } = useNavigation();
  const open = () => (onOpen ? onOpen(project) : navigate(projectPath(project)));
  const isDraft = project.status === 'DRAFT';
  const stage = STAGE[project.status];

  return (
    <tr onClick={open} style={{ cursor: 'pointer' }}>
      {/* Work Title & Category */}
      <td>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '14px' }}>{project.title}</span>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {categoryLabel(project.category)}
            {project.projectCode ? ` • ${project.projectCode}` : ''}
          </span>
        </div>
      </td>

      {/* Coordinator */}
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '24px',
              height: '24px',
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(238, 107, 80, 0.1)',
              color: '#EE6B50',
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={13} />
          </span>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Coordinator</span>
        </div>
      </td>

      {/* Stage (from status) */}
      <td style={{ minWidth: '130px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ flex: 1 }}>
            <ProgressBar progress={(stage / STAGE_COUNT) * 100} height={5} colorVariant={project.status === 'COMPLETED' ? 'success' : 'brand'} />
          </div>
          <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)', minWidth: '30px' }}>
            {project.status === 'CANCELLED' ? '-' : `${stage}/${STAGE_COUNT}`}
          </span>
        </div>
      </td>

      {/* Timeline */}
      <td>
        <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
          {isDraft ? `Saved ${formatDate(project.updatedAt)}` : describeTimeline(project)}
        </span>
      </td>

      {/* Quote */}
      <td>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: '13px' }}>
            {project.quote ? formatMoney(project.quote.price.amountMinor) : isDraft ? 'Not sent' : 'Pending'}
          </span>
          {project.quote?.expiresAt && (
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Valid until {formatDate(project.quote.expiresAt)}</span>
          )}
        </div>
      </td>

      {/* Status */}
      <td>
        <ProjectStatusBadge status={project.status} size="sm" />
      </td>

      {/* Last Update */}
      <td>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{relativeTime(project.updatedAt)}</span>
      </td>

      {/* Action */}
      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
        {isDraft && onDelete && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '4px' }}
            aria-label="Delete draft"
            title="Delete draft"
            disabled={deleting}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(project);
            }}
          >
            <Trash2 size={15} color="var(--text-tertiary)" />
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ padding: '4px' }}
          aria-label={isDraft ? 'Continue draft' : 'Open request'}
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
        >
          <ChevronRight size={16} color="var(--text-tertiary)" />
        </button>
      </td>
    </tr>
  );
};
