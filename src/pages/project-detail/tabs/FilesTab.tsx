import React, { useState } from 'react';
import type { Project, ProjectAttachment } from '../../../types';
import { formatBytes, formatDate } from '../../../services';
import { Download, Eye, FileText, PackageCheck, Search } from 'lucide-react';
import { DeliverablePreviewModal } from '../../../components/modals/DeliverablePreviewModal';
import { isPreviewable } from '../../../lib/filePreview';
import { EmptyState } from '../../../components/common/EmptyState';

interface FilesTabProps {
  project: Project;
}

type FilterId = 'all' | 'my_upload' | 'delivered';

const FILTER_TABS: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'All Files' },
  { id: 'my_upload', label: 'Your Uploads' },
  { id: 'delivered', label: 'Delivered' }
];

/* "PDF", "PNG", "DOCX" from the file name, falling back to the mime type. */
const fileKind = (name: string, mime: string): string => {
  const ext = name.includes('.') ? name.split('.').pop() : '';
  if (ext && ext.length <= 5) return ext.toUpperCase();
  const sub = mime.split('/').pop();
  return sub ? sub.toUpperCase() : 'File';
};

export const FilesTab: React.FC<FilesTabProps> = ({ project }) => {
  const [filterType, setFilterType] = useState<FilterId>('all');
  const [fileSearch, setFileSearch] = useState<string>('');
  const [preview, setPreview] = useState<ProjectAttachment | null>(null);

  const filteredFiles = project.attachments.filter(
    (f) => !fileSearch || f.name.toLowerCase().includes(fileSearch.toLowerCase())
  );

  const showUploads = filterType !== 'delivered';
  const showDelivered = filterType !== 'my_upload';

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-5)', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
            Files & Deliverables
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Files you sent with the request, and files delivered to you.
          </p>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: 'var(--space-4)'
        }}
      >
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              className={`btn btn-sm ${filterType === t.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setFilterType(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', width: '220px' }}>
          <Search size={14} color="var(--text-tertiary)" style={{ position: 'absolute', left: '10px', top: '10px' }} />
          <input
            type="text"
            className="form-input"
            style={{ padding: '6px 12px 6px 30px', fontSize: '12px' }}
            placeholder="Search files..."
            aria-label="Search files"
            value={fileSearch}
            onChange={(e) => setFileSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Your uploads */}
      {showUploads &&
        (filteredFiles.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={project.attachments.length === 0 ? 'No files attached' : 'No files match your search'}
            description={
              project.attachments.length === 0
                ? 'You did not attach files to this request. You can share files in the project chat.'
                : 'Try a different file name.'
            }
          />
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Type</th>
                  <th>Uploaded By</th>
                  <th>Date</th>
                  <th>Size</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredFiles.map((file) => (
                  <tr key={file.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <FileText size={16} color="var(--brand-primary)" style={{ flexShrink: 0 }} />
                        <span style={{ fontWeight: 500, color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                          {file.name}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span
                        style={{
                          fontSize: '11px',
                          backgroundColor: 'var(--bg-subtle)',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          color: 'var(--text-secondary)'
                        }}
                      >
                        {fileKind(file.name, file.type)}
                      </span>
                    </td>
                    <td>
                      <span style={{ color: 'var(--text-secondary)' }}>You</span>
                    </td>
                    <td>
                      <span style={{ color: 'var(--text-muted)' }}>{formatDate(file.uploadedAt ?? project.createdAt)}</span>
                    </td>
                    <td>
                      <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{formatBytes(file.sizeBytes)}</span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {isPreviewable(file) && (
                        <button type="button" className="btn btn-ghost btn-sm" title="Preview file" onClick={() => setPreview(file)}>
                          <Eye size={14} />
                          <span>Preview</span>
                        </button>
                      )}
                      {file.url ? (
                        <a
                          href={file.url}
                          download={file.name}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                          title="Download file"
                        >
                          <Download size={14} />
                          <span>Download</span>
                        </a>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Not available</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {/* Delivered files */}
      {showDelivered && (
        <div style={{ marginTop: showUploads ? 'var(--space-6)' : 0 }}>
          {showUploads && (
            <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-3)' }}>
              Delivered Files
            </h4>
          )}
          <EmptyState
            icon={PackageCheck}
            title="No delivered files yet"
            description="Files your Coordinator delivers will appear here. Until then, they are shared in the project chat."
          />
        </div>
      )}

      <DeliverablePreviewModal file={preview} uploadedBy="You" fallbackDate={project.createdAt} onClose={() => setPreview(null)} />
    </div>
  );
};
