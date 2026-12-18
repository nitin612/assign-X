/* Sample data for demo mode: one client account and projects in every PRD status and category. */
import type { ApiChatMessage, ApiNotification, ApiTicket } from '../services/types';
import type { DemoFile, DemoProject, DemoState } from './store';

export const DEMO_EMAIL = 'demo@assignx.in';
export const DEMO_USER_ID = 'usr_demo_client';

const HOUR = 3_600_000;

export function file(id: string, fileName: string, sizeBytes: number, mimeType: string, uploadedBy: DemoFile['uploadedBy'], createdAt: string): DemoFile {
  return { id, fileName, sizeBytes, mimeType, uploadedBy, createdAt };
}

export function chatMessage(
  id: string,
  projectId: string,
  role: 'client' | 'coordinator' | 'system',
  body: string,
  createdAt: string,
): ApiChatMessage {
  return {
    id,
    projectId,
    channel: 'client',
    kind: role === 'system' ? 'system' : 'message',
    sender: {
      role,
      label: role === 'coordinator' ? 'Coordinator' : role === 'system' ? 'AssignX' : null,
      isOwn: role === 'client',
    },
    body,
    status: 'sent',
    attachments: [],
    createdAt,
  };
}

function blankProject(now: number): Omit<DemoProject, 'id' | 'code' | 'title' | 'slug' | 'status' | 'description' | 'expertLabel'> {
  const at = new Date(now).toISOString();
  return {
    answers: [],
    extraNotes: null,
    urgency: 'STANDARD',
    deadlineUtc: null,
    deadlineText: null,
    briefFiles: [],
    quote: null,
    paidAt: null,
    amountPaidMinor: null,
    creditsAppliedInrMinor: 0,
    invoiceNumber: null,
    progress: null,
    snapshots: [],
    deliveredAt: null,
    deliveryNote: null,
    deliverables: [],
    approvedAt: null,
    rated: false,
    cancelledAt: null,
    cancelReason: null,
    refund: null,
    revisionsUsed: 0,
    flagsUsed: 0,
    hasUnread: false,
    pendingOrder: null,
    auto: {},
    createdAt: at,
    updatedAt: at,
  };
}

export function buildSeed(now: number): DemoState {
  const t = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString();
  const ahead = (hours: number) => new Date(now + hours * HOUR).toISOString();
  const base = (createdHoursAgo: number) => ({ ...blankProject(now - createdHoursAgo * HOUR) });

  const projects: DemoProject[] = [
    {
      ...base(30),
      id: 'prj_demo_writing',
      code: 'AXP-1048',
      title: 'Research paper on rooftop solar policy in India',
      slug: 'writing',
      status: 'in_progress',
      description: 'A 3,000 word research paper comparing rooftop solar subsidy schemes across five Indian states, with APA references.',
      expertLabel: 'Writing Expert',
      answers: [
        { key: 'wordCount', label: 'Word count', value: 3000 },
        { key: 'citationStyle', label: 'Citation style', value: 'APA 7th' },
        { key: 'audience', label: 'Audience', value: 'University course, final year' },
      ],
      urgency: 'EXPRESS',
      deadlineUtc: ahead(52),
      quote: { amountMinor: 650000, hours: 96, note: 'Includes one outline review before the full draft.', expiresAt: t(-120) },
      paidAt: t(26),
      amountPaidMinor: 650000,
      invoiceNumber: 'INV-2026-00183',
      progress: { percent: 45, label: 'Outline approved, writing sections 2 and 3', updatedAt: t(3) },
      hasUnread: true,
      updatedAt: t(3),
    },
    {
      ...base(120),
      id: 'prj_demo_design',
      code: 'AXP-1031',
      title: 'Logo and brand kit for Chai Junction cafe',
      slug: 'design',
      status: 'delivered',
      description: 'A modern logo with a warm colour palette, plus a one page brand kit for menus and Instagram.',
      expertLabel: 'Design Expert',
      answers: [
        { key: 'deliverables', label: 'What you need', value: ['Logo', 'Colour palette', 'Brand kit'] },
        { key: 'style', label: 'Style', value: 'Warm, friendly, hand drawn touches' },
      ],
      quote: { amountMinor: 1800000, hours: 120, note: 'Three logo concepts, then one refined direction.', expiresAt: t(-48) },
      paidAt: t(110),
      amountPaidMinor: 1800000,
      invoiceNumber: 'INV-2026-00171',
      progress: { percent: 100, label: 'Delivered', updatedAt: t(5) },
      snapshots: [file('fil_design_snap1', 'Logo concepts round 1.png', 842_000, 'image/png', 'coordinator', t(60))],
      deliveredAt: t(5),
      deliveryNote: 'Final logo in SVG and PNG, the colour palette and a one page brand kit. Approve to unlock the files.',
      deliverables: [
        file('fil_design_logo', 'Chai Junction logo.zip', 4_200_000, 'application/zip', 'coordinator', t(5)),
        file('fil_design_kit', 'Brand kit.pdf', 1_900_000, 'application/pdf', 'coordinator', t(5)),
      ],
      revisionsUsed: 1,
      hasUnread: true,
      updatedAt: t(5),
    },
    {
      ...base(20),
      id: 'prj_demo_creative',
      code: 'AXP-1052',
      title: '60 second product video for a skincare launch',
      slug: 'creative',
      status: 'awaiting_payment',
      description: 'Edit raw footage into a 60 second vertical video for Instagram Reels with captions and music.',
      expertLabel: 'Media Expert',
      answers: [
        { key: 'length', label: 'Video length', value: '60 seconds' },
        { key: 'format', label: 'Format', value: 'Vertical 9:16' },
      ],
      quote: { amountMinor: 1250000, hours: 72, note: 'Includes licensed background music and two caption styles.', expiresAt: ahead(140) },
      updatedAt: t(2),
    },
    {
      ...base(80),
      id: 'prj_demo_it',
      code: 'AXP-1039',
      title: 'Landing page for Prana Yoga studio',
      slug: 'it',
      status: 'in_review',
      description: 'A fast, mobile friendly landing page with class timings, a trial class form and WhatsApp button.',
      expertLabel: 'Development Expert',
      answers: [
        { key: 'pages', label: 'Pages', value: 1 },
        { key: 'stack', label: 'Preferred tech', value: 'No preference' },
      ],
      quote: { amountMinor: 3250000, hours: 144, note: 'Hosting setup included.', expiresAt: t(-20) },
      paidAt: t(76),
      amountPaidMinor: 3250000,
      invoiceNumber: 'INV-2026-00177',
      progress: { percent: 90, label: 'Final checks on phones and tablets', updatedAt: t(4) },
      snapshots: [
        file('fil_it_snap1', 'Homepage preview.png', 1_100_000, 'image/png', 'coordinator', t(30)),
        file('fil_it_snap2', 'Mobile preview.png', 640_000, 'image/png', 'coordinator', t(8)),
      ],
      updatedAt: t(4),
    },
    {
      ...base(2),
      id: 'prj_demo_ai',
      code: 'AXP-1055',
      title: 'WhatsApp chatbot for order tracking',
      slug: 'ai',
      status: 'awaiting_quote',
      description: 'A chatbot that answers "where is my order" on WhatsApp using our Shopify order data.',
      expertLabel: 'Automation Expert',
      answers: [{ key: 'platform', label: 'Platform', value: 'WhatsApp Business' }],
      urgency: 'STANDARD',
      updatedAt: t(2),
    },
    {
      ...base(400),
      id: 'prj_demo_marketing',
      code: 'AXP-1007',
      title: 'Instagram content calendar for March',
      slug: 'marketing',
      status: 'completed',
      description: 'A 30 day content calendar with captions and hashtags for a home bakery.',
      expertLabel: 'Marketing Expert',
      quote: { amountMinor: 450000, hours: 72, note: 'Captions in English and Hinglish.', expiresAt: t(300) },
      paidAt: t(390),
      amountPaidMinor: 450000,
      invoiceNumber: 'INV-2026-00121',
      progress: { percent: 100, label: 'Completed', updatedAt: t(330) },
      deliveredAt: t(340),
      deliveryNote: 'Calendar in Google Sheets format plus 30 captions.',
      deliverables: [file('fil_mkt_cal', 'March content calendar.xlsx', 96_000, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'coordinator', t(340))],
      approvedAt: t(330),
      updatedAt: t(330),
    },
    {
      ...base(600),
      id: 'prj_demo_research',
      code: 'AXP-0994',
      title: 'Market sizing for EV chargers in Pune',
      slug: 'research',
      status: 'completed',
      description: 'Estimate the number of home and public EV chargers Pune needs by 2030, with sources.',
      expertLabel: 'Research Expert',
      quote: { amountMinor: 2200000, hours: 168, note: 'Includes a 10 slide summary deck.', expiresAt: t(500) },
      paidAt: t(590),
      amountPaidMinor: 2200000,
      creditsAppliedInrMinor: 50000,
      invoiceNumber: 'INV-2026-00098',
      progress: { percent: 100, label: 'Completed', updatedAt: t(410) },
      deliveredAt: t(430),
      deliveryNote: 'Report and summary deck attached.',
      deliverables: [
        file('fil_res_report', 'EV charger market sizing.pdf', 2_400_000, 'application/pdf', 'coordinator', t(430)),
        file('fil_res_deck', 'Summary deck.pptx', 3_100_000, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'coordinator', t(430)),
      ],
      approvedAt: t(410),
      rated: true,
      updatedAt: t(410),
    },
    {
      ...base(200),
      id: 'prj_demo_other',
      code: 'AXP-1019',
      title: 'Clean up sales data in Excel',
      slug: 'other',
      status: 'cancelled',
      description: 'Remove duplicates and fix date formats in a 12,000 row sales sheet.',
      expertLabel: 'Expert',
      quote: { amountMinor: 300000, hours: 24, note: 'One pass of cleaning with a change log.', expiresAt: t(150) },
      cancelledAt: t(180),
      cancelReason: 'Cancelled by you before payment',
      updatedAt: t(180),
    },
  ];

  const m = (projectId: string, n: number, role: 'client' | 'coordinator' | 'system', body: string, hoursAgo: number) =>
    chatMessage(`msg_${projectId}_${n}`, projectId, role, body, t(hoursAgo));

  const messages: Record<string, ApiChatMessage[]> = {
    prj_demo_writing: [
      m('prj_demo_writing', 1, 'system', 'Task submitted. Your Coordinator is preparing a quote.', 30),
      m('prj_demo_writing', 2, 'coordinator', 'Hi Aarav, thanks for the clear brief. Your quote is ready: ₹6,500 for a 3,000 word paper in 4 days.', 29),
      m('prj_demo_writing', 3, 'system', 'Payment received. Work has started.', 26),
      m('prj_demo_writing', 4, 'client', 'Great. Can you include Gujarat and Karnataka in the five states?', 25),
      m('prj_demo_writing', 5, 'coordinator', 'Yes, both are in. The outline is approved and the expert is now writing sections 2 and 3.', 3),
    ],
    prj_demo_design: [
      m('prj_demo_design', 1, 'system', 'Payment received. Work has started.', 110),
      m('prj_demo_design', 2, 'coordinator', 'Here are three logo directions. Which one feels closest?', 60),
      m('prj_demo_design', 3, 'client', 'The second one, but a little warmer please.', 58),
      m('prj_demo_design', 4, 'coordinator', 'Done. Your final files are ready. Please review and approve when you are happy.', 5),
    ],
    prj_demo_creative: [
      m('prj_demo_creative', 1, 'system', 'Task submitted. Your Coordinator is preparing a quote.', 20),
      m('prj_demo_creative', 2, 'coordinator', 'Your quote is ready: ₹12,500, delivered within 72 hours of payment. Pay from the quote card to start.', 2),
    ],
    prj_demo_it: [
      m('prj_demo_it', 1, 'system', 'Payment received. Work has started.', 76),
      m('prj_demo_it', 2, 'coordinator', 'The homepage preview is in your files. Let me know if the colours work for you.', 30),
      m('prj_demo_it', 3, 'client', 'Looks lovely. Please make the trial class button bigger on mobile.', 28),
      m('prj_demo_it', 4, 'coordinator', 'Done. We are now running final checks on phones and tablets.', 4),
    ],
    prj_demo_ai: [
      m('prj_demo_ai', 1, 'system', 'Task submitted. Your Coordinator is preparing a quote.', 2),
      m('prj_demo_ai', 2, 'coordinator', 'Thanks! Quick question: roughly how many orders a day do you get?', 1),
    ],
    prj_demo_marketing: [
      m('prj_demo_marketing', 1, 'coordinator', 'Your calendar is delivered. Hope March goes well!', 340),
      m('prj_demo_marketing', 2, 'system', 'You approved the delivery. This project is complete.', 330),
    ],
    prj_demo_research: [
      m('prj_demo_research', 1, 'system', 'You approved the delivery. This project is complete.', 410),
    ],
    prj_demo_other: [
      m('prj_demo_other', 1, 'system', 'This project was cancelled before payment. Nothing was charged.', 180),
    ],
  };

  const n = (id: string, category: ApiNotification['category'], title: string, message: string, projectId: string | null, projectTitle: string | null, hoursAgo: number, isRead: boolean): ApiNotification => ({
    id,
    category,
    title,
    message,
    projectId,
    projectTitle,
    actionRoute: projectId ? `/work/${projectId}` : null,
    isRead,
    createdAt: t(hoursAgo),
  });

  const notifications: ApiNotification[] = [
    n('ntf_demo_1', 'approvals', 'Delivery ready for your approval', 'Your brand kit is ready. Review and approve to unlock the files.', 'prj_demo_design', 'Logo and brand kit for Chai Junction cafe', 5, false),
    n('ntf_demo_2', 'payments', 'Your quote is ready', 'Pay ₹12,500 to start your product video.', 'prj_demo_creative', '60 second product video for a skincare launch', 2, false),
    n('ntf_demo_3', 'messages', 'New message from your Coordinator', 'The outline is approved and writing has started.', 'prj_demo_writing', 'Research paper on rooftop solar policy in India', 3, false),
    n('ntf_demo_4', 'work', 'Final checks started', 'Your landing page is in final checks.', 'prj_demo_it', 'Landing page for Prana Yoga studio', 4, true),
    n('ntf_demo_5', 'system', 'Welcome to AssignX', 'Tell us what you need and your Coordinator will send a fixed quote.', null, null, 700, true),
  ];

  const tickets: ApiTicket[] = [
    {
      id: 'tkt_demo_1',
      subject: 'GST invoice for my research project',
      issueType: 'Billing',
      description: 'Could you add my company GSTIN to the invoice for the EV charger project?',
      status: 'Resolved',
      projectId: 'prj_demo_research',
      projectTitle: 'Market sizing for EV chargers in Pune',
      createdAt: t(400),
      updatedAt: t(380),
    },
  ];

  return {
    version: 1,
    seq: 100,
    users: [
      {
        id: DEMO_USER_ID,
        email: DEMO_EMAIL,
        role: 'CLIENT',
        fullName: 'Aarav Mehta',
        firstName: 'Aarav',
        lastName: 'Mehta',
        phoneE164: '+919876543210',
        whatsappE164: '+919876543210',
        dateOfBirth: '1996-04-12',
        segment: 'BUSINESS',
        businessName: 'Mehta Studio',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        status: 'ACTIVE',
        createdAt: t(720),
      },
    ],
    projects,
    messages,
    notifications,
    tickets,
    preferences: {
      milestoneNotify: true,
      supervisorMessageNotify: true,
      paymentInvoiceNotify: true,
      weeklyDigestNotify: false,
      notifyEmail: true,
      notifyPush: true,
      whatsappOptIn: true,
    },
    company: {
      companyName: 'Mehta Studio',
      gstNumber: '27ABCDE1234F1Z5',
      registeredAddress: '14 Lakeview Road, Baner',
      city: 'Pune',
      country: 'India',
      website: 'https://example.com',
      currency: 'INR',
    },
    credits: {
      balanceInrMinor: 150000,
      referral: { code: 'AARAV500', link: 'https://assignx.in/r/AARAV500', rewardInrMinor: 50000 },
      earned: [
        { id: 'crd_demo_1', amountInrMinor: 50000, reason: 'Referral: a friend completed their first project', createdAt: t(500) },
        { id: 'crd_demo_2', amountInrMinor: 150000, reason: 'Welcome credit', createdAt: t(700) },
      ],
      redeemed: [{ id: 'crd_demo_3', amountInrMinor: 50000, projectCode: 'AXP-0994', createdAt: t(590) }],
    },
    sessions: [
      { id: 'ses_demo_current', userAgent: 'This browser', ip: '127.0.0.1', createdAt: t(1), lastUsedAt: t(0) },
      { id: 'ses_demo_phone', userAgent: 'Chrome on Android', ip: '49.36.12.8', createdAt: t(50), lastUsedAt: t(20) },
    ],
    uploads: {},
  };
}
