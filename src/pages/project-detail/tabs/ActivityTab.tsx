import React from 'react';
import type { Project } from '../../../types';
import { formatDateTime } from '../../../services';
import { Clock, FileCheck } from 'lucide-react';

interface ActivityTabProps {
  project: Project;
}

/* No activity API yet. The only event we know for sure is when the request was sent. */
export const ActivityTab: React.FC<ActivityTabProps> = ({ project }) => (
  <div style={{ maxWidth: '780px', margin: '0 auto' }}>
    <div style={{ marginBottom: 'var(--space-6)' }}>
      <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
        Project Activity
      </h3>
      <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
        A record of what has happened on this request.
      </p>
    </div>

    <div className="card" style={{ padding: 'var(--space-6)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', position: 'relative' }}>
          <div
            style={{
              position: 'absolute',
              left: '15px',
              top: '32px',
              bottom: '-20px',
              width: '1px',
              backgroundColor: 'var(--border-subtle)'
            }}
          />
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9999px',
              backgroundColor: 'var(--bg-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              zIndex: 1,
              border: '1px solid var(--border-default)'
            }}
          >
            <FileCheck size={14} color="#2563EB" />
          </div>

          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '10px' }}>
              <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>Request sent</h4>
              <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', flexShrink: 0 }}>
                {formatDateTime(project.createdAt)}
              </span>
            </div>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.5 }}>
              You sent this request to AssignX.
            </p>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>Logged by: You</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9999px',
              backgroundColor: 'var(--bg-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              zIndex: 1,
              border: '1px dashed var(--border-default)'
            }}
          >
            <Clock size={14} color="#94A3B8" />
          </div>
          <div style={{ flex: 1 }}>
            <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-secondary)' }}>More history is coming soon</h4>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: 1.5 }}>
              Updates about this request appear in your notifications and the project chat for now.
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
);
