import React from 'react';
import type { Project } from '../../../types';
import { ChatThread } from '../../../components/chat/ChatThread';

interface MessagesTabProps {
  project: Project;
}

export const MessagesTab: React.FC<MessagesTabProps> = ({ project }) => (
  <div className="max-w-4xl mx-auto flex flex-col h-[640px]">
    <ChatThread projectId={project.id} variant="tab" title={project.title} projectCode={project.projectCode} className="flex-1" />
  </div>
);
