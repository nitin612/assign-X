import type { ApiWorkCategory } from '../services/types';

export type PrdCategorySlug =
  | 'writing'
  | 'design'
  | 'creative'
  | 'it'
  | 'ai'
  | 'marketing'
  | 'research'
  | 'other';

export type QuestionFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'url'
  | 'select'
  | 'multi_select'
  | 'yes_no_unsure'
  | 'yes_no'
  | 'yes_upload'
  | 'yes_upload_or_link'
  | 'text_with_upload';

export interface CategoryQuestionField {
  key: string;
  label: string;
  type: QuestionFieldType;
  options?: string[];
  required: boolean;
  placeholder?: string;
  helpText?: string;
  minLength?: number;
  maxLength?: number;
  min?: number;
}

export interface PrdCategoryConfig {
  slug: PrdCategorySlug;
  label: string;
  expertLabel: string;
  icon: string;
  color: string;
  bgColor: string;
  descriptor: string;
  /** Closest backend WorkCategory until the backend adopts PRD slugs (see docs/BACKEND-ASKS.md). */
  apiCategory: ApiWorkCategory;
  questions: CategoryQuestionField[];
}

export type UrgencyTier = 'standard' | 'express' | 'urgent';

export interface UrgencyTierOption {
  value: UrgencyTier;
  label: string;
  description: string;
}

export const URGENCY_TIERS: UrgencyTierOption[] = [
  {
    value: 'standard',
    label: 'Standard',
    description: 'Our usual pace',
  },
  {
    value: 'express',
    label: 'Express',
    description: 'Prioritised, faster turnaround',
  },
  {
    value: 'urgent',
    label: 'Urgent',
    description: 'Top of the queue, fastest possible',
  },
];

export type DeadlineQuickOption =
  | 'none'
  | '24h'
  | '2_3_days'
  | '1_week'
  | 'custom';

export const DEADLINE_QUICK_OPTIONS: { value: DeadlineQuickOption; label: string }[] = [
  { value: 'none', label: 'No fixed deadline' },
  { value: '24h', label: 'Within 24 hours' },
  { value: '2_3_days', label: '2 to 3 days' },
  { value: '1_week', label: 'Within a week' },
  { value: 'custom', label: 'Custom date' },
];

export type ClientSegment = 'individual' | 'business' | 'agency' | 'other';

export const CLIENT_SEGMENTS: { value: ClientSegment; label: string }[] = [
  { value: 'individual', label: 'Individual' },
  { value: 'business', label: 'Business' },
  { value: 'agency', label: 'Agency' },
  { value: 'other', label: 'Other' },
];

export const ACQUISITION_SOURCES = [
  'Google',
  'Instagram',
  'LinkedIn',
  'A friend',
  'WhatsApp',
  'X',
  'YouTube',
  'Other',
] as const;

export const PRD_CATEGORIES: PrdCategoryConfig[] = [
  {
    slug: 'writing',
    label: 'Writing & Content',
    expertLabel: 'Writing Expert',
    icon: 'PenTool',
    color: '#0891B2',
    bgColor: '#ECFEFF',
    descriptor: 'Articles, website copy, scripts, editing, technical docs, and product descriptions.',
    apiCategory: 'CONTENT_WRITING',
    questions: [
      {
        key: 'writingKind',
        label: 'What kind of writing',
        type: 'select',
        required: true,
        options: [
          'Blog or article',
          'Website copy',
          'Ad or sales copy',
          'Script',
          'Ghostwriting',
          'Product descriptions',
          'Technical documentation',
          'Editing or proofreading',
          'Other',
        ],
      },
      {
        key: 'wordCount',
        label: 'Approximate word count',
        type: 'number',
        required: false,
        placeholder: 'For example 1200',
        min: 1,
      },
      {
        key: 'audience',
        label: 'Who is the audience',
        type: 'text',
        required: true,
        placeholder: 'For example B2B SaaS founders or first-time buyers',
        maxLength: 300,
      },
      {
        key: 'tone',
        label: 'Tone',
        type: 'select',
        required: true,
        options: ['Formal', 'Conversational', 'Technical', 'Persuasive', 'Playful', 'Not sure'],
      },
      {
        key: 'brandVoiceGuide',
        label: 'Do you have a brand voice guide',
        type: 'yes_upload',
        required: false,
      },
      {
        key: 'keywords',
        label: 'Keywords or SEO targets',
        type: 'text',
        required: false,
        placeholder: 'Optional search terms or topics to include',
        maxLength: 300,
      },
      {
        key: 'outputFormat',
        label: 'Do you need this in a specific format',
        type: 'select',
        required: false,
        options: ['Google Doc', 'Word', 'Markdown', 'Direct to CMS', 'Not fussed'],
      },
    ],
  },
  {
    slug: 'design',
    label: 'Design',
    expertLabel: 'Design Expert',
    icon: 'Palette',
    color: '#8B5CF6',
    bgColor: '#F5F3FF',
    descriptor: 'Logos, brand identity, graphics, UI and UX design, print, packaging, and decks.',
    apiCategory: 'UI_UX_DESIGN',
    questions: [
      {
        key: 'designKind',
        label: 'What are we designing',
        type: 'select',
        required: true,
        options: [
          'Logo',
          'Full brand identity',
          'Social media graphics',
          'Website or app UI',
          'Print material',
          'Packaging',
          'Presentation',
          'Illustration',
          'Other',
        ],
      },
      {
        key: 'deliverableCount',
        label: 'How many deliverables',
        type: 'number',
        required: true,
        placeholder: 'For example 5',
        min: 1,
      },
      {
        key: 'dimensions',
        label: 'Dimensions or format needed',
        type: 'text',
        required: false,
        placeholder: 'For example 1080x1080px, A4, or responsive web',
        maxLength: 300,
      },
      {
        key: 'brandAssets',
        label: 'Do you have brand assets',
        type: 'select',
        required: true,
        options: ['Full brand guide', 'Logo only', 'Colours only', 'Nothing yet'],
      },
      {
        key: 'styleReferences',
        label: 'Any styles or references you like',
        type: 'text_with_upload',
        required: false,
        placeholder: 'Links or notes about styles you like',
      },
      {
        key: 'editableSourceFiles',
        label: 'Do you need editable source files',
        type: 'yes_no_unsure',
        required: true,
      },
      {
        key: 'outputFormats',
        label: 'Output formats required',
        type: 'multi_select',
        required: false,
        options: ['PNG', 'JPG', 'SVG', 'PDF', 'Figma', 'AI', 'PSD', 'Not sure'],
      },
    ],
  },
  {
    slug: 'creative',
    label: 'Creative & Media',
    expertLabel: 'Media Expert',
    icon: 'Video',
    color: '#F59E0B',
    bgColor: '#FEF3C7',
    descriptor: 'Video editing, motion graphics, audio production, podcasts, and social assets.',
    apiCategory: 'VIDEO_EDITING',
    questions: [
      {
        key: 'mediaKind',
        label: 'What kind of media work',
        type: 'select',
        required: true,
        options: [
          'Video editing',
          'Motion graphics',
          'Audio or podcast editing',
          'Photo retouching',
          'Social media video',
          'Subtitles',
          'Other',
        ],
      },
      {
        key: 'rawFootage',
        label: 'Do you have the raw footage or audio',
        type: 'yes_upload_or_link',
        required: true,
        options: ['Yes', 'No, we need to source it'],
      },
      {
        key: 'finalLength',
        label: 'Approximate final length',
        type: 'text',
        required: false,
        placeholder: 'For example 60 seconds or 15 minutes',
        maxLength: 200,
      },
      {
        key: 'aspectRatio',
        label: 'Aspect ratio or platform',
        type: 'multi_select',
        required: false,
        options: ['16:9', '9:16', '1:1', 'YouTube', 'Instagram', 'TikTok', 'LinkedIn', 'Other'],
      },
      {
        key: 'stockNeeded',
        label: 'Do you need music or stock footage sourced',
        type: 'yes_no_unsure',
        required: true,
      },
      {
        key: 'referenceVideos',
        label: 'Any reference videos',
        type: 'text',
        required: false,
        placeholder: 'Paste links or describe the pacing you want',
        maxLength: 400,
      },
    ],
  },
  {
    slug: 'it',
    label: 'IT & Software',
    expertLabel: 'Development Expert',
    icon: 'Globe',
    color: '#4F46E5',
    bgColor: '#EEF2FF',
    descriptor: 'Websites, mobile apps, scripts, APIs, integrations, bug fixes, QA, and DevOps.',
    apiCategory: 'WEBSITE_DEVELOPMENT',
    questions: [
      {
        key: 'itKind',
        label: 'What kind of work',
        type: 'select',
        required: true,
        options: [
          'New website',
          'New app',
          'New feature',
          'Bug fix',
          'Integration',
          'Script or automation',
          'Database work',
          'QA and testing',
          'Other',
        ],
      },
      {
        key: 'existingCodebase',
        label: 'Is there an existing codebase',
        type: 'yes_no',
        required: true,
      },
      {
        key: 'techStack',
        label: 'Tech stack if known',
        type: 'text',
        required: false,
        placeholder: 'For example React, Node, PostgreSQL',
        maxLength: 300,
      },
      {
        key: 'repoUrl',
        label: 'Repository or documentation link',
        type: 'url',
        required: false,
        placeholder: 'https://github.com/org/repo',
      },
      {
        key: 'systemAccess',
        label: 'Will access to your systems be required',
        type: 'yes_no_unsure',
        required: true,
      },
      {
        key: 'deploymentTarget',
        label: 'Where should this be deployed',
        type: 'text',
        required: false,
        placeholder: 'For example Vercel, AWS, or your own server',
        maxLength: 300,
      },
    ],
  },
  {
    slug: 'ai',
    label: 'AI Agents & Automations',
    expertLabel: 'Automation Expert',
    icon: 'Bot',
    color: '#10B981',
    bgColor: '#ECFDF5',
    descriptor: 'Chatbots, custom agents, workflow automations, AI pipelines, and data processing.',
    apiCategory: 'AI_AUTOMATION',
    questions: [
      {
        key: 'automationGoal',
        label: 'What do you want automated or built',
        type: 'textarea',
        required: true,
        placeholder: 'For example: qualify inbound leads from our web form, enrich company info, and post a summary to Slack.',
        helpText: 'Include what triggers the workflow and what the end result should look like.',
        maxLength: 1500,
      },
      {
        key: 'connectedTools',
        label: 'What tools does this need to connect to',
        type: 'text',
        required: false,
        placeholder: 'For example Slack, Sheets, HubSpot, WhatsApp',
        maxLength: 300,
      },
      {
        key: 'apiAccess',
        label: 'Do you have accounts and API access for those tools',
        type: 'yes_no_unsure',
        required: true,
      },
      {
        key: 'runFrequency',
        label: 'Roughly how often will this run',
        type: 'select',
        required: false,
        options: ['Continuously', 'Daily', 'Weekly', 'On demand', 'Not sure'],
      },
      {
        key: 'maintainer',
        label: 'Who will use or maintain it',
        type: 'select',
        required: false,
        options: ['Just me', 'My team', 'Our customers', 'Not sure'],
      },
      {
        key: 'handoverTraining',
        label: 'Do you need documentation or handover training',
        type: 'yes_no',
        required: false,
      },
    ],
  },
  {
    slug: 'marketing',
    label: 'Marketing',
    expertLabel: 'Marketing Expert',
    icon: 'Megaphone',
    color: '#EF4444',
    bgColor: '#FEF2F2',
    descriptor: 'SEO, paid ads, social media management, email campaigns, and brand strategy.',
    apiCategory: 'DIGITAL_MARKETING',
    questions: [
      {
        key: 'marketingAreas',
        label: 'What do you need help with',
        type: 'multi_select',
        required: true,
        options: [
          'SEO',
          'Paid advertising',
          'Social media',
          'Email marketing',
          'Content strategy',
          'Brand strategy',
          'Influencer marketing',
          'Other',
        ],
      },
      {
        key: 'marketingGoal',
        label: 'What is the goal',
        type: 'select',
        required: true,
        options: ['More traffic', 'More leads', 'More sales', 'Brand awareness', 'Launch a product', 'Other'],
      },
      {
        key: 'websiteLink',
        label: 'Website or brand link',
        type: 'url',
        required: false,
        placeholder: 'https://yourcompany.com',
      },
      {
        key: 'targetAudience',
        label: 'Who are you trying to reach',
        type: 'text',
        required: true,
        placeholder: 'Describe your target customers or market',
        maxLength: 300,
      },
      {
        key: 'engagementType',
        label: 'Is this a one-off or ongoing',
        type: 'select',
        required: true,
        options: ['One-off', 'Ongoing', 'Not sure'],
      },
      {
        key: 'existingAnalytics',
        label: 'Do you have existing analytics or ad accounts',
        type: 'yes_no',
        required: false,
      },
      {
        key: 'competitors',
        label: 'Any competitors we should look at',
        type: 'text',
        required: false,
        placeholder: 'List names or links',
        maxLength: 300,
      },
    ],
  },
  {
    slug: 'research',
    label: 'Research & Business',
    expertLabel: 'Research Expert',
    icon: 'Briefcase',
    color: '#2563EB',
    bgColor: '#EFF6FF',
    descriptor: 'Market research, competitor analysis, business plans, financial models, and pitch decks.',
    apiCategory: 'OTHER',
    questions: [
      {
        key: 'researchKind',
        label: 'What kind of work',
        type: 'select',
        required: true,
        options: [
          'Market research',
          'Competitor analysis',
          'Business plan',
          'Financial model',
          'Data analysis',
          'Pitch deck',
          'Report',
          'Other',
        ],
      },
      {
        key: 'decisionInformed',
        label: 'What decision will this inform',
        type: 'text',
        required: true,
        placeholder: 'For example pricing a new product or entering a new city',
        maxLength: 300,
      },
      {
        key: 'industryMarket',
        label: 'Industry or market',
        type: 'text',
        required: true,
        placeholder: 'For example B2B logistics in India',
        maxLength: 250,
      },
      {
        key: 'geographicScope',
        label: 'Geographic scope',
        type: 'text',
        required: false,
        placeholder: 'For example India, UK, or global',
        maxLength: 200,
      },
      {
        key: 'outputFormat',
        label: 'Output format',
        type: 'select',
        required: true,
        options: ['Report', 'Presentation', 'Spreadsheet', 'Written summary', 'Other'],
      },
      {
        key: 'existingData',
        label: 'Do you have existing data to work from',
        type: 'yes_upload',
        required: false,
      },
    ],
  },
  {
    slug: 'other',
    label: 'Something Else',
    expertLabel: 'Expert',
    icon: 'Cpu',
    color: '#475569',
    bgColor: '#F1F5F9',
    descriptor: 'Tell us what you need in plain words and attach any helpful files.',
    apiCategory: 'OTHER',
    questions: [],
  },
];

export const CATEGORY_BY_SLUG: Record<PrdCategorySlug, PrdCategoryConfig> = Object.fromEntries(
  PRD_CATEGORIES.map((c) => [c.slug, c]),
) as Record<PrdCategorySlug, PrdCategoryConfig>;

export function isPrdCategorySlug(value: unknown): value is PrdCategorySlug {
  return typeof value === 'string' && value in CATEGORY_BY_SLUG;
}

export function getPrdCategory(slug: PrdCategorySlug | string | undefined | null): PrdCategoryConfig {
  if (slug && isPrdCategorySlug(slug)) return CATEGORY_BY_SLUG[slug];
  return CATEGORY_BY_SLUG.other;
}

/** Maps a backend WorkCategory enum value to the closest PRD category slug. */
export function fromApiCategory(api: ApiWorkCategory | string | undefined | null): PrdCategorySlug {
  switch (api) {
    case 'CONTENT_WRITING':
      return 'writing';
    case 'UI_UX_DESIGN':
    case 'GRAPHIC_DESIGN':
      return 'design';
    case 'VIDEO_EDITING':
      return 'creative';
    case 'WEBSITE_DEVELOPMENT':
    case 'MOBILE_APP_DEVELOPMENT':
      return 'it';
    case 'AI_AUTOMATION':
      return 'ai';
    case 'DIGITAL_MARKETING':
      return 'marketing';
    case 'OTHER':
    default:
      return 'other';
  }
}

/** Resolves any slug, backend enum, or label into a PRD category slug. */
export function resolvePrdCategorySlug(input: string | undefined | null): PrdCategorySlug | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (isPrdCategorySlug(trimmed.toLowerCase())) return trimmed.toLowerCase() as PrdCategorySlug;
  const upper = trimmed.toUpperCase();
  const apiValues: ApiWorkCategory[] = [
    'WEBSITE_DEVELOPMENT',
    'MOBILE_APP_DEVELOPMENT',
    'UI_UX_DESIGN',
    'GRAPHIC_DESIGN',
    'VIDEO_EDITING',
    'AI_AUTOMATION',
    'DIGITAL_MARKETING',
    'CONTENT_WRITING',
    'OTHER',
  ];
  if ((apiValues as string[]).includes(upper)) return fromApiCategory(upper as ApiWorkCategory);
  const norm = trimmed.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
  const byLabel = PRD_CATEGORIES.find(
    (c) => c.label.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim() === norm,
  );
  if (byLabel) return byLabel.slug;
  const alias: Record<string, PrdCategorySlug> = {
    'website development': 'it',
    'mobile app development': 'it',
    'ui ux design': 'design',
    'graphic design': 'design',
    'video editing': 'creative',
    'ai and automation': 'ai',
    'ai automation': 'ai',
    'digital marketing': 'marketing',
    'content writing': 'writing',
    'research and business': 'research',
    'something else': 'other',
    // Config slugs planned by DM-001 / SUB-001 (it-software, writing-content, ...).
    'it software': 'it',
    'writing content': 'writing',
    'creative media': 'creative',
    'research business': 'research',
  };
  return alias[norm] ?? null;
}

/** Translates a PRD category slug to the backend enum, preserving specialisations where applicable. */
export function toApiCategory(slug: PrdCategorySlug, answers?: Record<string, unknown>): ApiWorkCategory {
  if (slug === 'it') {
    if (answers?.itKind === 'New app') return 'MOBILE_APP_DEVELOPMENT';
    return 'WEBSITE_DEVELOPMENT';
  }
  if (slug === 'design') {
    const k = String(answers?.designKind ?? '');
    if (k === 'Logo' || k === 'Full brand identity' || k === 'Social media graphics' || k === 'Print material' || k === 'Packaging' || k === 'Illustration') {
      return 'GRAPHIC_DESIGN';
    }
    return 'UI_UX_DESIGN';
  }
  return CATEGORY_BY_SLUG[slug].apiCategory;
}
