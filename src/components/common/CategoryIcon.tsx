/* Icon for a work category. The backend sends lucide icon names; unknown names fall back to a generic icon. */
import React from 'react';
import { Bot, Cpu, Globe, Layout, Megaphone, Palette, PenTool, Smartphone, Video } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WorkCategory } from '../../types';

const BY_CATEGORY: Record<WorkCategory, LucideIcon> = {
  WEBSITE_DEVELOPMENT: Globe,
  MOBILE_APP_DEVELOPMENT: Smartphone,
  UI_UX_DESIGN: Layout,
  GRAPHIC_DESIGN: Palette,
  VIDEO_EDITING: Video,
  AI_AUTOMATION: Bot,
  DIGITAL_MARKETING: Megaphone,
  CONTENT_WRITING: PenTool,
  OTHER: Cpu,
};

export const CategoryIcon: React.FC<{ category: WorkCategory; size?: number; className?: string }> = ({ category, size = 18, className }) => {
  const Icon = BY_CATEGORY[category] ?? Cpu;
  return <Icon size={size} className={className} />;
};
