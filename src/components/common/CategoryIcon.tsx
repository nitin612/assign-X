/* Icon for a work category (PRD slug or legacy backend enum). */
import React from 'react';
import { Bot, Briefcase, Cpu, Globe, Layout, Megaphone, Palette, PenTool, Smartphone, Video } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WorkCategory } from '../../types';
import type { PrdCategorySlug } from '../../config/prdCategories';

const BY_CATEGORY: Record<WorkCategory | PrdCategorySlug, LucideIcon> = {
  WEBSITE_DEVELOPMENT: Globe,
  MOBILE_APP_DEVELOPMENT: Smartphone,
  UI_UX_DESIGN: Layout,
  GRAPHIC_DESIGN: Palette,
  VIDEO_EDITING: Video,
  AI_AUTOMATION: Bot,
  DIGITAL_MARKETING: Megaphone,
  CONTENT_WRITING: PenTool,
  OTHER: Cpu,
  writing: PenTool,
  design: Palette,
  creative: Video,
  it: Globe,
  ai: Bot,
  marketing: Megaphone,
  research: Briefcase,
  other: Cpu,
};

export const CategoryIcon: React.FC<{
  category: WorkCategory | PrdCategorySlug;
  size?: number;
  className?: string;
}> = ({ category, size = 18, className }) => {
  const Icon = BY_CATEGORY[category] ?? Cpu;
  return <Icon size={size} className={className} />;
};
