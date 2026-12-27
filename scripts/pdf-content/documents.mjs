/**
 * What the site's PDFs say. scripts/draw-pdfs.mjs sets it; the two essays are
 * the Markdown files beside this one. pdf-documents.test.mjs holds the facts
 * to the site's own data (biography.ts, awsCertifications.ts, talks.ts).
 */

export const CONTACT = {
  email: 'contact@thechrisgrey.com',
  phone: '(615) 219-9425',
  tel: '+16152199425',
  handle: '@thechrisgrey',
  site: 'thechrisgrey.com',
};

export const SPEAKING = {
  title: 'Speaking Topics: Christian Perez',
  back: 'Speaking',
  front: 'Topics',
  eyebrow: 'Christian Perez · @thechrisgrey',
  line: 'Ten years in the Army. Now building for quantum and AI.',
  intro:
    'Christian Perez served ten years in the U.S. Army, five of them in Special Forces, and is the Founder & CEO of QDEV INC, which builds software for quantum computing developers, and of Altivum® Inc. He speaks to veterans, founders and organizations about technology, leadership and life after the uniform.',
  formats: [
    'Keynote presentations (30–60 minutes)',
    'Panel discussions and fireside chats',
    'Workshops and breakout sessions',
    'Podcast and media interviews',
  ],
  groups: [
    {
      title: 'AI & Emerging Technology',
      summary:
        'Artificial intelligence, cloud architecture, and the technologies changing business and national security.',
      topics: [
        [
          'AI for the Rest of Us',
          'Artificial intelligence explained for non-technical leaders and small business owners.',
        ],
        ['Cloud-Native by Design', 'Building scalable, intelligent infrastructure from the ground up.'],
        ['The Autonomous Future', 'How veterans can lead in robotics and autonomous systems.'],
        ['Generative AI in Practice', 'Real-world applications beyond the hype.'],
      ],
    },
    {
      title: 'Veteran Transition & Leadership',
      summary: 'Lessons from five years in Special Forces on resilience, identity, and life after the uniform.',
      topics: [
        ['Beyond the Assessment', 'Forging strength and purpose in the transition from military to civilian life.'],
        ['The Warrior Mindset', 'Applying Special Forces principles to business and life.'],
        ['From Green Beret to Entrepreneur', 'Translating military experience into business success.'],
        ['Leading Without Rank', 'Influence, adaptability, and mission-first leadership in civilian settings.'],
      ],
    },
    {
      title: 'Entrepreneurship & Small Business',
      summary: 'Practical strategies for founders and small business owners.',
      topics: [
        ['Compete and Win', 'How small businesses can use AI and cloud to outperform larger competitors.'],
        ['Startup Strategy for Veterans', 'From idea to execution with military precision.'],
        ['Building in Public', 'Lessons from launching VetROI™, Elo™, and Altivum.'],
        ['Certifications as Career Capital', 'The return on cloud and AI credentials.'],
      ],
    },
  ],
  recent: { title: 'Amazon Braket, click by click', detail: 'AWS User Group Clarksville, 2026' },
};

export const FACT_SHEET = {
  title: 'Fact Sheet: Christian Perez',
  name: ['Christian', 'Perez'],
  eyebrow: 'Fact sheet',
  line: 'Founder, former Green Beret and podcast host.',
  facts: [
    ['Companies', 'Founder & CEO, QDEV INC and Altivum® Inc.'],
    ['Army', '2012–2022, five years in Special Forces'],
    ['Army role', 'Green Beret, Special Forces Medical Sergeant (18D), 1st Special Forces Group'],
    ['Award', 'Bronze Star Medal, Afghanistan, 2019–2020'],
    ['AWS', '12 AWS certifications, AWS Community Builder'],
    ['Book', 'Beyond the Assessment'],
    ['Based in', 'Clarksville, Tennessee'],
  ],
  sections: [
    {
      title: 'QDEV INC',
      url: 'quantumdev.io',
      body: 'Builds software for quantum computing developers.',
    },
    {
      title: 'Altivum® Inc.',
      url: 'thechrisgrey.com/altivum',
      body: 'Tennessee-based public benefit corporation and AWS Partner, with three branches.',
      rows: [
        ['Vanguard', 'Software for veterans, students and career starters: VetROI™ and Elo™'],
        ['Logic', 'Cloud migration and AI integration for businesses at every level'],
        ['Press', 'Educational media: The Vector Podcast, books and articles'],
      ],
    },
    {
      title: 'Current work',
      rows: [
        ['VetROI™', 'AI-powered software for veteran career pipelines, with Austin Peay State University'],
        ['Community', 'Leads the AWS User Group – Clarksville and the “Clarksville on the Cloud” initiative'],
        ['Podcast', 'Hosts The Vector Podcast: AI, cloud and entrepreneurship for veterans and founders'],
      ],
    },
    {
      title: 'Technical expertise',
      rows: [
        ['Generative AI', 'AWS Generative AI Developer – Professional, “Early Adopter” badge'],
        ['Multicloud', 'AWS, IBM Cloud, Google Cloud and Oracle'],
      ],
    },
  ],
};

export const ESSAYS = [
  {
    source: 'from-keating-to-coding.md',
    out: 'public/assets/documents/From Keating to Coding.pdf',
    title: 'From Keating to Coding',
    subtitle: 'What Dead Poets Society Teaches Us About Prompt Engineering',
    eyebrow: 'Essay · 2nd edition',
  },
  {
    source: 'turning-tactical-skills.md',
    out: 'public/assets/documents/Turning Tactical Skills into Technical Impact.pdf',
    title: 'Turning Tactical Skills into Technical Impact',
    subtitle: 'For veterans interested in building with AWS',
    eyebrow: 'Essay',
  },
];
