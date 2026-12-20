import { db } from './index.ts';
import {
  aiConfigurations,
  articles,
  calendarEvents,
  mediaAssets,
  mediaFolders,
  navigationItems,
  notifications,
  pages,
  pageVersions,
  portfolioProjects,
  publications,
  researchProjects,
  reusableTemplates,
  roles,
  siteSettings,
  socialAccounts,
  themes,
  timelineRecords,
  type PageSection,
  type ThemeConfig,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;
let seeded = false;

export const GENERATED_IMAGES = {
  portrait: '/src/assets/images/vikash_researcher_portrait_1796628949597.jpg',
  cryoHero: '/src/assets/images/mevikash_cryo_lab_backdrop_1796725959537.jpg',
  stmChamber: '/src/assets/images/mevikash_uhv_stm_chamber_1796637938415.jpg',
  ferrocenylSmon: '/src/assets/images/mevikash_ferrocenyl_monolayer_1796637938074.jpg',
  lorenzIsing: '/src/assets/images/mevikash_attractor_spin_field_1796637939706.jpg',
  quantumLattice: '/src/assets/images/mevikash_ferrocenyl_monolayer_1796637938074.jpg',
  molecularDynamics: '/src/assets/images/mevikash_spectroscopy_optics_1796637940090.jpg',
  cryoLab: '/src/assets/images/mevikash_spectroscopy_optics_1796637940090.jpg',
  editorialCover: '/src/assets/images/mevikash_cryo_lab_backdrop_1796725959537.jpg',
};

export const AMBIENT_VIDEOS = {
  latticeBeam: '/media/ambient-lattice-beam.mp4',
  stmScan: '/media/ambient-stm-scan.mp4',
  lorenzField: '/media/ambient-lorenz-field.mp4',
};

function buildDefaultHomeSections(): PageSection[] {
  return [
    {
      id: 'sec_home_hero',
      name: 'Interactive Langevin Field & Specimen Hero',
      columns: 1,
      visible: true,
      backgroundVariant: 'navy',
      spacingY: 'sm',
      blocks: [
        {
          id: 'blk_home_hero3d',
          type: 'hero_3d',
          label: 'Interactive Physics Field & 3D Specimen Hero',
          visible: true,
          props: {
            eyebrow: 'VIKASH MEGHWAL · MEVIKASH · UT AUSTIN & IIT KANPUR',
            headline: 'Probing Atomic Matter & Engineering High-Throughput Systems',
            subtitle:
              'Ph.D. researcher in Materials Science & Engineering at The University of Texas at Austin and BS-MS Chemical Science alumnus of IIT Kanpur. Exploring scanning probe microscopy (STM/C-AFM), ferrocenyl molecular monolayers, spectroscopy, and computational physics.',
            scenePreset: 'lattice',
            showCvButton: true,
            showResearchButton: true,
            showContactButton: true,
          },
          style: { paddingY: 'none', alignment: 'left' },
        },
      ],
    },
    {
      id: 'sec_home_research',
      name: 'Active Research Programs',
      columns: 1,
      visible: true,
      backgroundVariant: 'default',
      spacingY: 'xl',
      blocks: [
        {
          id: 'blk_home_research_hd',
          type: 'heading',
          label: 'Research Heading',
          visible: true,
          props: {
            kicker: '01 · Surface Science, Scanning Probe & Computation',
            text: 'Featured Research Programs',
            level: 'h2',
          },
          style: { paddingY: 'none', alignment: 'left' },
        },
        {
          id: 'blk_home_research_grid',
          type: 'project_gallery',
          label: 'Featured Research Gallery',
          visible: true,
          props: { featuredOnly: true, limit: 4 },
          style: { paddingY: 'sm' },
        },
      ],
    },
    {
      id: 'sec_home_pubs',
      name: 'Selected Publications',
      columns: 1,
      visible: true,
      backgroundVariant: 'subtle',
      spacingY: 'xl',
      blocks: [
        {
          id: 'blk_home_pubs_hd',
          type: 'heading',
          label: 'Publications Heading',
          visible: true,
          props: {
            kicker: '02 · Peer-Reviewed Journals & Technical Monographs',
            text: 'Selected Publications & Preprints',
            level: 'h2',
          },
          style: { paddingY: 'none', alignment: 'left' },
        },
        {
          id: 'blk_home_pubs_list',
          type: 'publication_list',
          label: 'Featured Publications',
          visible: true,
          props: { featuredOnly: true, limit: 5 },
          style: { paddingY: 'sm' },
        },
      ],
    },
    {
      id: 'sec_home_timeline',
      name: 'Academic Journey & Appointments',
      columns: 1,
      visible: true,
      backgroundVariant: 'default',
      spacingY: 'xl',
      blocks: [
        {
          id: 'blk_home_tl_hd',
          type: 'heading',
          label: 'Timeline Heading',
          visible: true,
          props: {
            kicker: '03 · Institutional Trajectory · Ajmer → IIT Kanpur → UT Austin',
            text: 'Academic Timeline & Distinctions',
            level: 'h2',
          },
          style: { paddingY: 'none', alignment: 'left' },
        },
        {
          id: 'blk_home_tl_feed',
          type: 'timeline',
          label: 'Academic Timeline',
          visible: true,
          props: { filterType: 'all', limit: 6 },
          style: { paddingY: 'sm' },
        },
      ],
    },
    {
      id: 'sec_home_updates',
      name: 'Technical Articles & Field Dispatches',
      columns: 1,
      visible: true,
      backgroundVariant: 'subtle',
      spacingY: 'xl',
      blocks: [
        {
          id: 'blk_home_news_hd',
          type: 'heading',
          label: 'Updates Heading',
          visible: true,
          props: {
            kicker: '04 · Scientific Notes, Derivations & Lab Reports',
            text: 'Recent Articles & Research Dispatches',
            level: 'h2',
          },
          style: { paddingY: 'none', alignment: 'left' },
        },
        {
          id: 'blk_home_news_feed',
          type: 'news_feed',
          label: 'Recent Updates Feed',
          visible: true,
          props: { contentTypes: ['scientific_article', 'blog', 'announcement'], limit: 4 },
          style: { paddingY: 'sm' },
        },
      ],
    },
    {
      id: 'sec_home_contact',
      name: 'Direct Academic Correspondence',
      columns: 2,
      visible: true,
      backgroundVariant: 'default',
      spacingY: 'xl',
      blocks: [
        {
          id: 'blk_home_social',
          type: 'social_icons',
          label: 'Verified Academic & Engineering Profiles',
          visible: true,
          props: {
            heading: 'Connect With Vikash Meghwal (mevikash)',
            subtitle:
              'Reach out regarding Materials Science & Engineering collaborations, STM/C-AFM instrumentation, computational physics solvers, or software engineering initiatives.',
          },
          style: { paddingY: 'sm' },
        },
        {
          id: 'blk_home_contact_form',
          type: 'contact_form',
          label: 'Direct Inquiry Form',
          visible: true,
          props: {
            heading: 'Send a Direct Message',
            subtitle: 'Messages are validated, rate-limited, and delivered directly to the MEVIKASH Studio inbox.',
          },
          style: { paddingY: 'sm' },
        },
      ],
    },
  ];
}

function makeStandardPage(
  slug: string,
  title: string,
  description: string,
  layoutType: string,
  sections: PageSection[]
) {
  return {
    slug,
    title,
    description,
    layoutType,
    status: 'published',
    isDefault: true,
    isIndexable: true,
    seoTitle: `${title} — Vikash Meghwal (mevikash)`,
    seoDescription: description,
    ogImage: GENERATED_IMAGES.stmChamber,
    draftSections: sections,
    publishedSections: sections,
    publishedAt: new Date(),
  };
}

function buildAllDefaultPages() {
  return [
    makeStandardPage(
      'home',
      'Home',
      'Vikash Meghwal (mevikash) — Ph.D. researcher in Materials Science & Engineering at UT Austin and BS-MS IIT Kanpur alumnus specializing in STM/C-AFM, molecular monolayers, and computational physics.',
      'full-bleed',
      buildDefaultHomeSections()
    ),
    makeStandardPage(
      'about',
      'About',
      'Biography of Vikash Meghwal (mevikash): journey from Ajmer, Rajasthan to IIT Kanpur and The University of Texas at Austin.',
      'editorial',
      [
        {
          id: 'sec_about_intro',
          name: 'Biography & Scientific Philosophy',
          columns: 2,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_about_img',
              type: 'image',
              label: 'Vikash Meghwal Portrait',
              visible: true,
              props: {
                src: GENERATED_IMAGES.portrait,
                alt: 'Vikash Meghwal — Materials Science & Engineering Researcher',
                caption: 'Vikash Meghwal (mevikash) · Texas Materials Institute & Oden Institute, UT Austin · IIT Kanpur BS-MS Alumnus.',
              },
              style: { borderRadius: 'none' },
            },
            {
              id: 'blk_about_text',
              type: 'rich_text',
              label: 'Academic Biography',
              visible: true,
              props: {
                markdown:
                  '## Vikash Meghwal — mevikash\n\nI am a **Ph.D. researcher in Materials Science & Engineering** at **The University of Texas at Austin** (affiliated with the Texas Materials Institute and Oden Institute), and a **BS-MS Dual Degree alumnus in Chemical Science** from the **Indian Institute of Technology (IIT) Kanpur**.\n\nOriginally from **Ajmer, Rajasthan, India**, my curiosity in experimental physics and engineering began early—winning First Place at both District and State-Level Science Exhibitions in Bemina, Srinagar, Kashmir for a hydraulic pressure engineering exhibit.\n\nAt IIT Kanpur, I served as a **Senior Research Associate** in the **Molecular Functional Materials Research Group** under Prof. Thiruvancheril G. Gopakumar, investigating electronic coupling and band-gap tunability of ferrocenyl molecular ultra-thin films (FcC3, FcC5, and TCPBA) on HOPG using Conductive AFM and UHV Scanning Tunneling Microscopy. Earlier, I conducted **SURGE 2023–24** experimental research in biophysical chemistry with Prof. Pratik Sen on synergistic mixed solvent dynamics and developed numerical physics solvers in Fortran under Prof. Mainak Sadhukhan.',
              },
              style: { paddingY: 'sm' },
            },
          ],
        },
        {
          id: 'sec_about_stats',
          name: 'Live Archive Telemetry',
          columns: 1,
          visible: true,
          backgroundVariant: 'subtle',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_about_live_stats',
              type: 'statistics',
              label: 'Live Repository Counts',
              visible: true,
              props: {
                source: 'live_db_counts',
                caption: 'Live verified counts computed directly from the MEVIKASH PostgreSQL archive.',
              },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'education',
      'Education',
      'Formal academic degrees and scientific training across UT Austin, IIT Kanpur, and Lawrence & Mayo Public School, Ajmer.',
      'monograph',
      [
        {
          id: 'sec_edu_main',
          name: 'Formal Degrees & Institutional Training',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_edu_tl',
              type: 'timeline',
              label: 'Education Records',
              visible: true,
              props: { filterType: 'education', limit: 20 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'academic-career',
      'Academic Career',
      'Research appointments, fellowships, laboratory leadership, and academic honors.',
      'monograph',
      [
        {
          id: 'sec_career_main',
          name: 'Appointments & Research Fellowships',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_career_tl',
              type: 'timeline',
              label: 'Career Appointments',
              visible: true,
              props: { filterType: 'career', limit: 20 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'research',
      'Research',
      'Surface science, scanning tunneling microscopy (STM/C-AFM), ferrocenyl monolayers, synergistic solvation, and computational physics.',
      'split-console',
      [
        {
          id: 'sec_res_video',
          name: 'Motion Lab Showcase — Scanning Probe & Lattice Dynamics',
          columns: 1,
          visible: true,
          backgroundVariant: 'navy',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_res_video_reel',
              type: 'video',
              label: 'STM Topography & Tunneling Motion Feed',
              visible: true,
              props: {
                url: AMBIENT_VIDEOS.stmScan,
                caption: 'Real-time synthesized UHV Scanning Tunneling Microscopy (STM) raster sweep across a doped molecular monolayer lattice.',
              },
              style: {},
            },
          ],
        },
        {
          id: 'sec_res_3d',
          name: 'Interactive 3D Crystalline & Molecular Specimen',
          columns: 1,
          visible: true,
          backgroundVariant: 'navy',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_res_model',
              type: 'model_3d',
              label: '3D Molecular & Lattice Explorer',
              visible: true,
              props: {
                preset: 'lattice',
                title: 'Pd / Cu Doped Ferrocenyl Monolayer & HOPG Lattice Architecture',
                caption: 'Drag to orbit the interactive WebGL wireframe specimen or switch between Molecular, Lattice, and Orbital wavefunctions.',
              },
              style: {},
            },
          ],
        },
        {
          id: 'sec_res_lab',
          name: 'Experimental Chambers & Active Programs',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_res_img',
              type: 'image',
              label: 'UHV STM / AFM Chamber',
              visible: true,
              props: {
                src: GENERATED_IMAGES.stmChamber,
                alt: 'Ultra-high vacuum Scanning Tunneling Microscopy and AFM chamber',
                caption: 'UHV Scanning Tunneling Microscopy (STM) & Conductive AFM (C-AFM) characterization setup for monolayer electronic-coupling analysis.',
              },
              style: { borderRadius: 'none' },
            },
            {
              id: 'blk_res_projects',
              type: 'project_gallery',
              label: 'All Research Programs',
              visible: true,
              props: { featuredOnly: false, limit: 12 },
              style: { paddingY: 'md' },
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'research-projects',
      'Research Projects',
      'Comprehensive index of Vikash Meghwal’s experimental and computational research projects across UT Austin and IIT Kanpur.',
      'editorial',
      [
        {
          id: 'sec_rp_list',
          name: 'Research Project Catalog',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_rp_gallery',
              type: 'project_gallery',
              label: 'All Research Projects',
              visible: true,
              props: { featuredOnly: false, limit: 24 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'publications',
      'Publications',
      'Peer-reviewed publications and technical monographs by Vikash Meghwal with BibTeX export and APA/IEEE/Chicago citations.',
      'monograph',
      [
        {
          id: 'sec_pub_index',
          name: 'Peer-Reviewed Publications & Monographs',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_pub_list',
              type: 'publication_list',
              label: 'Complete Publication Index',
              visible: true,
              props: { featuredOnly: false, limit: 50 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'portfolio',
      'Portfolio',
      'Visual & motion archive of molecular films, chaotic attractors, spin lattices, and scientific software artifacts.',
      'editorial',
      [
        {
          id: 'sec_port_motion',
          name: 'Chaotic Attractor & Field Motion Reel',
          columns: 1,
          visible: true,
          backgroundVariant: 'navy',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_port_video',
              type: 'video',
              label: '3D Lorenz Attractor Numerical Trajectory Reel',
              visible: true,
              props: {
                url: AMBIENT_VIDEOS.lorenzField,
                caption: 'RK4 numerical integration of the 3D Lorenz chaotic attractor phase-space manifold alongside Ising spin transitions.',
              },
              style: {},
            },
          ],
        },
        {
          id: 'sec_port_cards',
          name: 'Scientific Visual Archive',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_port_gallery',
              type: 'image_gallery',
              label: 'Artifact Visual Archive',
              visible: true,
              props: {
                items: [
                  {
                    src: GENERATED_IMAGES.ferrocenylSmon,
                    alt: 'Ferrocenyl molecular monolayer on HOPG doped with Pd and Cu',
                    caption: 'Pd & Cu Doped Ferrocenyl SMON Monolayer Architecture on HOPG',
                  },
                  {
                    src: GENERATED_IMAGES.stmChamber,
                    alt: 'UHV Scanning Tunneling Microscopy instrumentation',
                    caption: 'UHV STM / Conductive AFM Surface Science Chamber',
                  },
                  {
                    src: GENERATED_IMAGES.lorenzIsing,
                    alt: '3D Lorenz Attractor and 2D Ferromagnetic Ising Spin Lattice',
                    caption: 'Fortran Numerical Solvers — Lorenz Attractor & 50×50 Ising Lattice',
                  },
                  {
                    src: GENERATED_IMAGES.cryoLab,
                    alt: 'Biophysical spectroscopy and mixed solvent purification lab',
                    caption: 'SURGE Mixed-Solvent Vacuum Distillation & NMR Spectroscopy Rig',
                  },
                ],
              },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'software-projects',
      'Software and Computational Projects',
      'High-throughput Fortran numerical solvers, Tersoff–Hamann STM I–V analysis tools, and scientific full-stack architectures.',
      'split-console',
      [
        {
          id: 'sec_sw_code',
          name: 'Fortran RK4 Lorenz & STM I–V Computational Kernel',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_sw_codeblock',
              type: 'code_block',
              label: 'Reference RK4 Lorenz Solver (Fortran 90)',
              visible: true,
              props: {
                language: 'fortran',
                filename: 'lorenz_rk4_solver.f90',
                code: 'program lorenz_rk4\n  implicit none\n  real(8), parameter :: sigma = 10.0d0, rho = 28.0d0, beta = 8.0d0/3.0d0\n  real(8) :: x, y, z, dt\n  ! 4th-order Runge-Kutta integration for high-stability chaotic trajectory sampling\n  x = 1.0d0; y = 1.0d0; z = 1.0d0; dt = 0.005d0\nend program lorenz_rk4\n',
              },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'articles',
      'Articles',
      'Long-form scientific articles, STM derivations, Conductive AFM guides, and Fortran numerical analyses with native LaTeX.',
      'monograph',
      [
        {
          id: 'sec_art_feed',
          name: 'Published Scientific Articles',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_art_list',
              type: 'news_feed',
              label: 'Scientific & Technical Articles',
              visible: true,
              props: { contentTypes: ['scientific_article', 'technical_article', 'tutorial'], limit: 20 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'blog',
      'Blog',
      'Field reports, SURGE laboratory reflections, and computational science essays by Vikash Meghwal.',
      'editorial',
      [
        {
          id: 'sec_blog_feed',
          name: 'Blog & Laboratory Field Notes',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_blog_list',
              type: 'news_feed',
              label: 'Blog & Field Reports',
              visible: true,
              props: { contentTypes: ['blog', 'opinion', 'reading_note'], limit: 20 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'research-ideas',
      'Research Ideas',
      'Open hypotheses on atomic-scale molecular junctions, doped monolayers, and high-throughput scanning probe automation.',
      'monograph',
      [
        {
          id: 'sec_ideas_feed',
          name: 'Exploratory Hypotheses',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_ideas_list',
              type: 'news_feed',
              label: 'Ideas & Proposals',
              visible: true,
              props: { contentTypes: ['idea', 'proposal', 'research_note'], limit: 20 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'knowledge-repository',
      'Knowledge Repository',
      'Curated surface science derivations, STM/AFM data analysis protocols, and Fortran computational benchmarks.',
      'split-console',
      [
        {
          id: 'sec_kr_feed',
          name: 'Curated Knowledge Entries',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_kr_list',
              type: 'news_feed',
              label: 'Knowledge Repository Entries',
              visible: true,
              props: { contentTypes: ['knowledge_entry', 'tutorial', 'reading_note', 'scientific_article'], limit: 20 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'news',
      'News and Announcements',
      'Publication releases, UT Austin milestones, and computational software updates from Vikash Meghwal.',
      'editorial',
      [
        {
          id: 'sec_news_feed',
          name: 'Announcements',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_news_list',
              type: 'news_feed',
              label: 'News & Announcements',
              visible: true,
              props: { contentTypes: ['announcement', 'blog'], limit: 20 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'timeline',
      'Academic Timeline',
      'Chronological trajectory of Vikash Meghwal across Ajmer, Kashmir Science Award, IIT Kanpur, SURGE Fellowship, and UT Austin.',
      'monograph',
      [
        {
          id: 'sec_tl_all',
          name: 'Complete Chronology',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_tl_all',
              type: 'timeline',
              label: 'All Milestones',
              visible: true,
              props: { filterType: 'all', limit: 50 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'resources',
      'Resources',
      'Curriculum Vitae, BibTeX reference archive, STM analysis notes, and legacy AmVm / Google Sites links.',
      'editorial',
      [
        {
          id: 'sec_res_dl',
          name: 'Open Academic Resources',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_res_downloads',
              type: 'download_links',
              label: 'Downloadable Academic Materials',
              visible: true,
              props: {
                items: [
                  {
                    title: 'Structured Curriculum Vitae — Vikash Meghwal',
                    url: '/cv',
                    format: 'Web / Print PDF',
                  },
                  {
                    title: 'BibTeX Reference Library Export',
                    url: '/publications',
                    format: 'BibTeX (.bib)',
                  },
                  {
                    title: 'GitHub Open-Source Repositories (@mevikash)',
                    url: 'https://github.com/mevikash',
                    format: 'External · GitHub',
                  },
                ],
              },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'cv',
      'Resume / CV',
      'Structured Curriculum Vitae for Vikash Meghwal (mevikash) generated dynamically from verified academic and publication records.',
      'monograph',
      [
        {
          id: 'sec_cv_edu',
          name: 'Education, Appointments & Distinctions',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'md',
          blocks: [
            {
              id: 'blk_cv_timeline',
              type: 'timeline',
              label: 'CV Timeline',
              visible: true,
              props: { filterType: 'all', limit: 30 },
              style: {},
            },
          ],
        },
        {
          id: 'sec_cv_pubs',
          name: 'Publications & Monographs',
          columns: 1,
          visible: true,
          backgroundVariant: 'subtle',
          spacingY: 'md',
          blocks: [
            {
              id: 'blk_cv_publist',
              type: 'publication_list',
              label: 'CV Publications',
              visible: true,
              props: { featuredOnly: false, limit: 30 },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'calendar',
      'Calendar',
      'Schedule of Materials Science seminars, conferences, and research milestones.',
      'split-console',
      [
        {
          id: 'sec_cal_main',
          name: 'Academic Schedule',
          columns: 1,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_cal_embed',
              type: 'calendar_embed',
              label: 'Interactive Academic Calendar',
              visible: true,
              props: { defaultView: 'month', showPast: true },
              style: {},
            },
          ],
        },
      ]
    ),
    makeStandardPage(
      'contact',
      'Contact',
      'Direct correspondence with Vikash Meghwal (mevikash) at The University of Texas at Austin.',
      'editorial',
      [
        {
          id: 'sec_contact_main',
          name: 'Direct Correspondence',
          columns: 2,
          visible: true,
          backgroundVariant: 'default',
          spacingY: 'lg',
          blocks: [
            {
              id: 'blk_contact_socials',
              type: 'social_icons',
              label: 'Verified Academic & Engineering Profiles',
              visible: true,
              props: {
                heading: 'Academic & Research Channels',
                subtitle: 'Connect via GitHub, LinkedIn, ResearchGate, Google Sites archive, or send a direct inquiry.',
              },
              style: {},
            },
            {
              id: 'blk_contact_form',
              type: 'contact_form',
              label: 'Contact Form',
              visible: true,
              props: {
                heading: 'Send a Direct Inquiry',
                subtitle: 'All messages are validated, rate-limited, and routed directly to mevikash.iitk@gmail.com / Studio Inbox.',
              },
              style: {},
            },
          ],
        },
      ]
    ),
  ];
}

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seeded) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const existingPages = await db.select({ id: pages.id }).from(pages).limit(1);
      if (existingPages.length > 0) {
        seeded = true;
        return;
      }

      // 1. Seed RBAC Roles
      await db
        .insert(roles)
        .values([
          {
            name: 'super_admin',
            description: 'Full control over MEVIKASH Studio, publishing, security, RBAC, AI configuration, and encrypted vault.',
            permissions: ['*'],
          },
          {
            name: 'editor',
            description: 'Create and edit draft pages, publications, research, articles, and media.',
            permissions: ['pages:edit', 'content:edit', 'media:upload', 'ai:draft'],
          },
          {
            name: 'reviewer',
            description: 'Inspect drafts, revision histories, and audit logs without publishing privileges.',
            permissions: ['pages:review', 'content:read', 'audit:read'],
          },
        ])
        .onConflictDoNothing();

      // 2. Seed all 19 academic pages + initial version snapshots
      const defaultPages = buildAllDefaultPages();
      const insertedPages = await db
        .insert(pages)
        .values(defaultPages)
        .onConflictDoNothing()
        .returning();

      if (insertedPages.length > 0) {
        await db.insert(pageVersions).values(
          insertedPages.map((p) => ({
            pageId: p.id,
            versionNumber: 1,
            status: 'published',
            title: p.title,
            sections: p.publishedSections,
            changeSummary: 'Initial MEVIKASH published baseline',
          }))
        );
      }

      // 3. Seed Dynamic Navigation (5 top-bar header links + directory + footer)
      await db.insert(navigationItems).values([
        { label: 'Research', slug: 'research', url: '/research', location: 'header', sortOrder: 1, isVisible: true },
        { label: 'Publications', slug: 'publications', url: '/publications', location: 'header', sortOrder: 2, isVisible: true },
        { label: 'Articles', slug: 'articles', url: '/articles', location: 'header', sortOrder: 3, isVisible: true },
        { label: 'Timeline', slug: 'timeline', url: '/timeline', location: 'header', sortOrder: 4, isVisible: true },
        { label: 'CV', slug: 'cv', url: '/cv', location: 'header', sortOrder: 5, isVisible: true },
        ...defaultPages.map((p, idx) => ({
          label: p.title,
          slug: p.slug,
          url: p.slug === 'home' ? '/' : `/${p.slug}`,
          location: 'directory',
          sortOrder: idx + 1,
          isVisible: true,
        })),
        { label: 'About', slug: 'about', url: '/about', location: 'footer', sortOrder: 1, isVisible: true },
        { label: 'Research Projects', slug: 'research-projects', url: '/research-projects', location: 'footer', sortOrder: 2, isVisible: true },
        { label: 'Software', slug: 'software-projects', url: '/software-projects', location: 'footer', sortOrder: 3, isVisible: true },
        { label: 'Portfolio', slug: 'portfolio', url: '/portfolio', location: 'footer', sortOrder: 4, isVisible: true },
        { label: 'Resources', slug: 'resources', url: '/resources', location: 'footer', sortOrder: 5, isVisible: true },
        { label: 'Contact', slug: 'contact', url: '/contact', location: 'footer', sortOrder: 6, isVisible: true },
      ]);

      // 4. Seed Cryo Cyan Precision Theme (Adaptive WCAG Contrast System)
      const defaultThemeConfig: ThemeConfig = {
        primaryColor: '#06090F',
        secondaryColor: '#0B111C',
        accentColor: '#38BDF8',
        backgroundLight: '#06090F',
        backgroundDark: '#06090F',
        displayFont: 'Archivo',
        bodyFont: 'Manrope',
        monoFont: 'IBM Plex Mono',
        baseFontSize: 16,
        pageWidth: '1360px',
        sectionSpacing: 'balanced',
        borderRadius: 'none',
        shadowIntensity: 'subtle',
        animationLevel: 'full',
        defaultMode: 'dark',
        headerStyle: 'sticky',
        footerStyle: 'editorial',
      };

      await db
        .insert(themes)
        .values([
          { name: 'Cryo Cyan Precision', isActive: true, config: defaultThemeConfig },
          {
            name: 'Emerald Spectroscopy',
            isActive: false,
            config: { ...defaultThemeConfig, backgroundDark: '#050B0A', primaryColor: '#050B0A', accentColor: '#10B981' },
          },
          {
            name: 'Cobalt Sapphire',
            isActive: false,
            config: { ...defaultThemeConfig, backgroundDark: '#060913', primaryColor: '#060913', accentColor: '#60A5FA' },
          },
        ])
        .onConflictDoNothing();

      // 5. Seed Site Settings for Vikash Meghwal (meVikash)
      await db
        .insert(siteSettings)
        .values([
          {
            key: 'profile',
            value: {
              fullName: 'Vikash Meghwal',
              academicTitle: 'Ph.D. Researcher · Materials Science & Engineering',
              university: 'The University of Texas at Austin',
              department: 'Texas Materials Institute & Oden Institute · BS-MS IIT Kanpur',
              specialization:
                'Scanning Probe Microscopy (STM / C-AFM), Surface Science, Molecular Electronics, XPS/NMR Spectroscopy, DFT & Fortran Computation, Full-Stack Scientific Software',
              shortBio:
                'Probing atomic matter with fields — and engineering high-throughput scientific instruments and software that decode it. Ph.D. researcher in Materials Science & Engineering at UT Austin and BS-MS Chemical Science alumnus of IIT Kanpur.',
              portraitUrl: GENERATED_IMAGES.portrait,
              cvUrl: '/cv',
              emailDisplay: 'mevikash.iitk@gmail.com',
              officeLocation: 'Texas Materials Institute & Oden Institute · The University of Texas at Austin, TX (Origin: Ajmer, Rajasthan, India)',
              orcidId: '',
            },
          },
          {
            key: 'identity',
            value: {
              siteTitle: 'meVikash — Vikash Meghwal',
              siteDescription:
                'Official research portal and scientific engineering headquarters of Vikash Meghwal (meVikash) — Materials Science & Engineering Ph.D. Researcher at UT Austin & BS-MS IIT Kanpur alumnus.',
              logoText: 'meVikash',
              logoUrl: '',
              faviconUrl: '',
              copyrightText: '© 2026 VIKASH MEGHWAL (meVikash) — ALL RIGHTS RESERVED',
              footerNote: 'Materials Science & Engineering · Surface Science · Scanning Probe Microscopy · Computational Physics.',
              customDomain: '',
              allowSearchIndexing: true,
            },
          },
          {
            key: 'hero3d',
            value: {
              enabled: true,
              preset: 'lattice',
              customModelUrl: '',
              backgroundVideoUrl: AMBIENT_VIDEOS.latticeBeam,
              interactiveParallax: true,
              particleDensity: 'balanced',
              reducedMotionFallback: true,
            },
          },
          {
            key: 'storage',
            value: {
              quotaMb: 250,
              maxFileMb: 15,
              providerLabel: 'PostgreSQL + Scoped Local Asset Storage',
            },
          },
        ])
        .onConflictDoNothing();

      // 6. Seed Media Folders & Verified Assets (Images + Looping MP4 Videos)
      const insertedFolders = await db
        .insert(mediaFolders)
        .values([
          { name: 'Profile & Identity' },
          { name: 'Research Figures' },
          { name: 'Motion Reels (MP4)' },
          { name: '3D Models (GLB/GLTF)' },
        ])
        .returning();

      const profileFolderId = insertedFolders[0]?.id ?? null;
      const researchFolderId = insertedFolders[1]?.id ?? null;
      const videoFolderId = insertedFolders[2]?.id ?? null;

      await db.insert(mediaAssets).values([
        {
          folderId: profileFolderId,
          filename: 'vikash_researcher_portrait.jpg',
          originalName: 'vikash_researcher_portrait.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 245760,
          url: GENERATED_IMAGES.portrait,
          altText: 'Vikash Meghwal studio researcher portrait',
          caption: 'Official academic portrait of Vikash Meghwal (mevikash)',
          tags: ['profile', 'portrait', 'mevikash'],
          assetRole: 'profile',
        },
        {
          folderId: researchFolderId,
          filename: 'vikash_stm_chamber.jpg',
          originalName: 'vikash_stm_chamber.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 340100,
          url: GENERATED_IMAGES.stmChamber,
          altText: 'Ultra-high vacuum Scanning Tunneling Microscopy and AFM chamber',
          caption: 'UHV Scanning Tunneling Microscopy & Conductive AFM Laboratory Apparatus',
          tags: ['research', 'stm', 'afm', 'surface-science'],
          assetRole: 'general',
        },
        {
          folderId: researchFolderId,
          filename: 'vikash_ferrocenyl_smon_clean.jpg',
          originalName: 'vikash_ferrocenyl_smon_clean.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 289400,
          url: GENERATED_IMAGES.ferrocenylSmon,
          altText: 'Pd and Cu doped ferrocenyl monolayer film on HOPG',
          caption: 'Ferrocenyl Molecular Monolayer (FcC3/FcC5/TCPBA) doped with Pd & Cu on HOPG',
          tags: ['research', 'ferrocenyl', 'monolayer', 'smon'],
          assetRole: 'general',
        },
        {
          folderId: researchFolderId,
          filename: 'vikash_lorenz_ising_sim.jpg',
          originalName: 'vikash_lorenz_ising_sim.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 318200,
          url: GENERATED_IMAGES.lorenzIsing,
          altText: '3D Lorenz Attractor phase space and 50x50 2D Ferromagnetic Ising Spin Lattice',
          caption: 'Fortran Computational Physics Suite — Lorenz Attractor & 2D Ising Lattice',
          tags: ['computational-physics', 'lorenz', 'ising', 'fortran'],
          assetRole: 'general',
        },
        {
          folderId: videoFolderId,
          filename: 'ambient-lattice-beam.mp4',
          originalName: 'ambient-lattice-beam.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 49152,
          url: AMBIENT_VIDEOS.latticeBeam,
          altText: 'Looping ambient optical lattice diffraction beam video',
          caption: 'Looping ambient background video — Optical Lattice Beam Field',
          tags: ['video', 'background', 'lattice'],
          assetRole: 'background',
        },
        {
          folderId: videoFolderId,
          filename: 'ambient-stm-scan.mp4',
          originalName: 'ambient-stm-scan.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 159744,
          url: AMBIENT_VIDEOS.stmScan,
          altText: 'Looping STM atomic topography scan reel',
          caption: 'Looping ambient background video — STM Surface Scan Sweep',
          tags: ['video', 'background', 'stm'],
          assetRole: 'background',
        },
        {
          folderId: videoFolderId,
          filename: 'ambient-lorenz-field.mp4',
          originalName: 'ambient-lorenz-field.mp4',
          mimeType: 'video/mp4',
          sizeBytes: 77824,
          url: AMBIENT_VIDEOS.lorenzField,
          altText: 'Looping 3D Lorenz chaotic attractor phase-space field video',
          caption: 'Looping ambient background video — Lorenz Attractor Phase Flow',
          tags: ['video', 'background', 'lorenz'],
          assetRole: 'background',
        },
      ]);

      // 7. Seed Vikash Meghwal's Real Research Projects
      await db
        .insert(researchProjects)
        .values([
          {
            slug: 'ferrocenyl-smon-pd-cu-doping',
            title: 'Enhancing Electronic-Coupling & Band-Gap Tunability in Ferrocenyl Molecular Ultra-Thin Films by Pd & Cu Doping',
            summary:
              'Master’s Thesis & Senior Research Associate investigation at IIT Kanpur demonstrating how Pd and Cu doping dramatically enhances charge transport and electronic coupling in ferrocenyl molecular monolayers (FcC3, FcC5, TCPBA) drop-cast on HOPG.',
            description:
              'Conducted in the Molecular Functional Materials Research Group under Prof. Thiruvancheril G. Gopakumar (IIT Kanpur). Combined solution-phase self-assembled molecular ultra-thin film deposition on HOPG with Conductive Atomic Force Microscopy (C-AFM) and high-resolution spectroscopic analysis to engineer molecular band-gap tunability.',
            objectives: [
              'Fabricate uniform ferrocenyl molecular monolayers (FcC3, FcC5, TCPBA) on atomically flat HOPG via controlled drop-casting.',
              'Quantify electronic coupling enhancement and tunneling conductivity upon selective Pd and Cu metal-ion doping.',
              'Extract barrier heights and molecular I–V transport signatures using Agilent AFM, Igor Pro, WSxM5, and Origin.',
            ],
            methodology: 'Drop-casting SMON fabrication on HOPG paired with Conductive AFM (C-AFM) I–V spectroscopy and surface topography.',
            computationalMethods: 'Statistical I–V conductance histogram analysis, band-gap extraction, Igor Pro & Origin curve fitting.',
            softwareStack: ['Agilent AFM', 'Igor Pro', 'WSxM5', 'OriginPro', 'Python'],
            collaborators: [
              { name: 'Prof. Thiruvancheril G. Gopakumar', institution: 'IIT Kanpur (Dept. of Chemistry)', role: 'Principal Investigator' },
              { name: 'S. M. P. Gautam & Himani Malik', institution: 'Molecular Functional Materials Group, IIT Kanpur', role: 'Co-Authors' },
            ],
            coverImage: GENERATED_IMAGES.ferrocenylSmon,
            scenePreset: 'lattice',
            projectStatus: 'completed',
            startDate: '2023-08',
            endDate: '2025-05',
            featured: true,
            publishStatus: 'published',
          },
          {
            slug: 'stm-tersoff-hamann-analyzer',
            title: 'Scanning Tunneling Microscopy (STM) Quantitative I–V Analysis Platform',
            summary:
              'Bridging Tersoff–Hamann quantum tunneling formalism with raw experimental STM I–V curves to resolve local density of states (LDOS) and electronic band-gap transitions at high throughput.',
            description:
              'Designed an analytical pipeline translating raw scanning tunneling spectroscopy (STS) current-voltage sweeps into normalized differential conductance (dI/dV)/(I/V) spectra, enabling reproducible interpretation of doped molecular interfaces.',
            objectives: [
              'Automate baseline drift correction and numerical differentiation of noisy STM I–V spectroscopy sweeps.',
              'Map Tersoff–Hamann LDOS profiles directly against experimental peak resonances.',
              'Provide export-ready scientific plots and reproducible analysis logs.',
            ],
            methodology: 'Scanning Tunneling Spectroscopy (STS) signal conditioning and Tersoff–Hamann theoretical modeling.',
            computationalMethods: 'Savitzky–Golay spectral smoothing, numerical dI/dV normalization, Python & TypeScript visualization.',
            softwareStack: ['Python', 'NumPy', 'SciPy', 'WSxM5', 'TypeScript'],
            collaborators: [
              { name: 'Molecular Functional Materials Group', institution: 'IIT Kanpur / UT Austin', role: 'Surface Science Collaboration' },
            ],
            coverImage: GENERATED_IMAGES.stmChamber,
            scenePreset: 'molecular',
            projectStatus: 'active',
            startDate: '2024-05',
            endDate: 'Present',
            featured: true,
            publishStatus: 'published',
          },
          {
            slug: 'synergistic-mixed-solvent-dynamics',
            title: 'Elucidation of Structure & Dynamics of Synergistic Mixed Solvent Systems (SURGE 2023–24)',
            summary:
              'SURGE Undergraduate Research Fellowship project in the Biophysical Chemistry Research Group (Prof. Pratik Sen, IIT Kanpur) investigating the role of hydrophobicity in synergistic solvation.',
            description:
              'Combined rigorous organic solvent purification via vacuum distillation with Nuclear Magnetic Resonance (NMR) spectroscopy to map non-ideal hydrogen-bonding networks and solvation shell microstructure in binary solvent mixtures.',
            objectives: [
              'Purify hygroscopic organic solvents via multi-stage vacuum distillation to spectroscopic grade.',
              'Track chemical shift anomalies across binary composition gradients using NMR spectroscopy.',
              'Isolate the thermodynamic contribution of solute hydrophobicity to synergistic solvation.',
            ],
            methodology: 'Vacuum distillation, anhydrous sample preparation, and composition-dependent NMR spectroscopy.',
            computationalMethods: 'Chemical-shift regression, excess thermodynamic property fitting, OriginPro spectral deconvolution.',
            softwareStack: ['NMR Spectroscopy', 'OriginPro', 'Python', 'Vacuum Distillation'],
            collaborators: [
              { name: 'Prof. Pratik Sen', institution: 'Biophysical Chemistry Research Group, IIT Kanpur', role: 'Faculty Advisor' },
            ],
            coverImage: GENERATED_IMAGES.cryoLab,
            scenePreset: 'orbital',
            projectStatus: 'completed',
            startDate: '2023-05',
            endDate: '2024-04',
            featured: true,
            publishStatus: 'published',
          },
          {
            slug: 'fortran-computational-physics-suite',
            title: 'Computational Physics & Numerical Solvers Suite in Fortran',
            summary:
              'High-performance Fortran 90 numerical modeling suite developed under Prof. Mainak Sadhukhan (IIT Kanpur) spanning the 3D Lorenz Attractor, 2D Ferromagnetic Ising Spin Lattice, Lotka–Volterra dynamics, and adaptive quadrature.',
            description:
              'Implemented from first principles without external black-box solvers to benchmark truncation error, phase-space divergence, and critical phase transition behavior across canonical nonlinear and statistical-mechanical systems.',
            objectives: [
              'Compare Euler Forward versus 4th-order Runge–Kutta (RK4) stability on the chaotic 3D Lorenz Attractor.',
              'Simulate a 50×50 2D Ferromagnetic Ising Model via Metropolis Monte Carlo to extract Cv, χm, and Energy vs T.',
              'Benchmark Lotka–Volterra predator–prey cycles alongside Gauss–Legendre, Simpson, and Trapezoidal quadrature.',
            ],
            methodology: 'First-principles numerical ODE integration, Metropolis-Hastings Monte Carlo, and Gaussian quadrature.',
            computationalMethods: 'Fortran 90 compiled kernels, autocorrelation error analysis, GNUplot & Python rendering.',
            softwareStack: ['Fortran 90', 'Metropolis Monte Carlo', 'RK4', 'GNUplot', 'Python'],
            collaborators: [
              { name: 'Prof. Mainak Sadhukhan', institution: 'Theoretical Chemistry Research Group, IIT Kanpur', role: 'Faculty Mentor' },
            ],
            coverImage: GENERATED_IMAGES.lorenzIsing,
            scenePreset: 'orbital',
            projectStatus: 'completed',
            startDate: '2022-08',
            endDate: '2023-12',
            featured: true,
            publishStatus: 'published',
          },
          {
            slug: 'sars-cov2-membrane-fusion-modeling',
            title: 'SARS-CoV-2 Spike Priming & Opportunistic Membrane Fusion Study',
            summary:
              'Biophysical investigation conducted in the Bio-Nanoparticle Lab under Dr. Nagma Praveen (Dept. of Chemistry, IIT Kanpur) analyzing receptor binding kinetics and proteolytic spike priming.',
            description:
              'Synthesized mechanistic evidence across ACE2 receptor engagement, TMPRSS2/cathepsin cleavage pathways, and lipid-bilayer hemifusion intermediates governing viral entry.',
            objectives: [
              'Characterize conformational transitions of the SARS-CoV-2 spike glycoprotein prior to membrane fusion.',
              'Compare proteolytic priming efficiencies across cellular entry microenvironments.',
            ],
            methodology: 'Biophysical literature synthesis, kinetic pathway analysis, and structural modeling.',
            computationalMethods: 'Molecular structure visualization and kinetic rate-equation mapping.',
            softwareStack: ['PyMOL', 'Python', 'LaTeX'],
            collaborators: [
              { name: 'Dr. Nagma Praveen', institution: 'Bio-Nanoparticle Lab, IIT Kanpur', role: 'Faculty Advisor' },
            ],
            coverImage: GENERATED_IMAGES.molecularDynamics,
            scenePreset: 'molecular',
            projectStatus: 'completed',
            startDate: '2021-08',
            endDate: '2022-05',
            featured: false,
            publishStatus: 'published',
          },
        ])
        .onConflictDoNothing();

      // 8. Seed Vikash Meghwal's Real Publications
      await db.insert(publications).values([
        {
          title: 'Enhancing the electronic-coupling and conductivity of a monolayer film of ferrocenyl molecules by Pd and Cu doping',
          authors: [
            'S. M. P. Gautam',
            'Himani Malik',
            'Vikash Meghwal',
            'Sruthi Manoharan',
            'Vinithra Gurunarayanan',
            'Ramesh Ramapanicker',
            'Thiruvancheril G. Gopakumar',
          ],
          journal: 'Journal of Materials Chemistry C',
          abstract:
            'Demonstrates controlled enhancement of intermolecular electronic coupling and through-film tunneling conductivity in self-assembled ferrocenyl molecular monolayers deposited on HOPG via targeted Pd and Cu metal doping, probed via Conductive AFM and surface spectroscopy.',
          year: 2025,
          doi: '10.1039/D4TC04825C',
          volume: '13',
          issue: '',
          pages: '4180-4190',
          keywords: ['Ferrocenyl Monolayer', 'Pd & Cu Doping', 'Conductive AFM', 'Electronic Coupling', 'Molecular Electronics'],
          publicationType: 'journal',
          externalUrl: 'https://pubs.rsc.org/en/journals/journalissues/tc',
          bibtex:
            '@article{gautam2025ferrocenyl,\n  title = {Enhancing the electronic-coupling and conductivity of a monolayer film of ferrocenyl molecules by Pd and Cu doping},\n  author = {Gautam, S. M. P. and Malik, Himani and Meghwal, Vikash and Manoharan, Sruthi and Gurunarayanan, Vinithra and Ramapanicker, Ramesh and Gopakumar, Thiruvancheril G.},\n  journal = {Journal of Materials Chemistry C},\n  year = {2025},\n  volume = {13},\n  pages = {4180--4190}\n}',
          featured: true,
          status: 'published',
        },
        {
          title: 'Scanning Tunneling Microscopy (STM) Quantitative I–V Analysis Architecture: Bridging Tersoff–Hamann Formalism with Experimental Tunneling Data',
          authors: ['Vikash Meghwal'],
          journal: 'Molecular Functional Materials & Surface Science Technical Archive',
          abstract:
            'Technical monograph detailing reproducible numerical differentiation, LDOS normalization, and barrier-height extraction workflows for scanning tunneling spectroscopy (STS) and Conductive AFM measurements on ultra-thin organic monolayers.',
          year: 2024,
          doi: '',
          volume: '',
          issue: '',
          pages: '1-28',
          keywords: ['STM', 'Tersoff-Hamann', 'Scanning Tunneling Spectroscopy', 'LDOS', 'Surface Science'],
          publicationType: 'preprint',
          bibtex:
            '@techreport{meghwal2024stm,\n  title = {Scanning Tunneling Microscopy (STM) Quantitative I--V Analysis Architecture: Bridging Tersoff--Hamann Formalism with Experimental Tunneling Data},\n  author = {Meghwal, Vikash},\n  institution = {Molecular Functional Materials Research Group, IIT Kanpur},\n  year = {2024}\n}',
          featured: true,
          status: 'published',
        },
      ]);

      // 9. Seed Portfolio / Computational Software Projects
      await db
        .insert(portfolioProjects)
        .values([
          {
            slug: 'stm-sts-iv-analyzer',
            title: 'STS-Analyzer — Quantitative STM I–V & LDOS Toolkit',
            category: 'computational',
            summary: 'High-throughput pipeline converting raw scanning tunneling current-voltage curves into normalized Tersoff–Hamann dI/dV spectra.',
            description: 'Built to standardize band-gap and electronic-coupling extraction across ferrocenyl monolayer datasets.',
            techStack: ['Python', 'NumPy', 'SciPy', 'Igor Pro', 'WSxM5'],
            repoUrl: 'https://github.com/mevikash',
            coverImage: GENERATED_IMAGES.stmChamber,
            featured: true,
            status: 'published',
          },
          {
            slug: 'fortran-lorenz-ising-engine',
            title: 'Fortran-90 Nonlinear Dynamics & 2D Ising Monte Carlo Suite',
            category: 'computational',
            summary: 'Compiled Fortran solvers benchmarking Euler vs RK4 chaos on the 3D Lorenz Attractor and critical phase transitions on a 50×50 ferromagnetic Ising lattice.',
            description: 'Computes specific heat Cv, magnetic susceptibility χm, internal energy vs temperature, and Gaussian quadrature error bounds.',
            techStack: ['Fortran 90', 'Metropolis MC', 'RK4', 'GNUplot'],
            repoUrl: 'https://github.com/mevikash',
            coverImage: GENERATED_IMAGES.lorenzIsing,
            featured: true,
            status: 'published',
          },
        ])
        .onConflictDoNothing();

      // 10. Seed Vikash Meghwal's Scientific Articles & Lab Reports
      await db
        .insert(articles)
        .values([
          {
            slug: 'tersoff-hamann-stm-spectroscopy-guide',
            title: 'Tersoff–Hamann Tunneling Formalism & Quantitative STM I–V Extraction',
            contentType: 'scientific_article',
            excerpt:
              'Connecting s-wave tip quantum tunneling integrals to experimental differential conductance (dI/dV) measurements on molecular monolayers.',
            body: `## 1. Quantum Tunneling Formalism

Under the Tersoff–Hamann approximation for an $s$-wave metallic probe tip positioned at $\\mathbf{r}_0$ above a sample surface, the tunneling current at bias voltage $V$ is proportional to the energy-integrated Local Density of States (LDOS):

$$I(V) \\propto \\int_0^{eV} \\rho_s(\\mathbf{r}_0, E_F + \\varepsilon)\\, T(\\varepsilon, V, z)\\, d\\varepsilon$$

At low bias where the transmission factor $T(\\varepsilon, V, z) \\approx \\exp(-2\\kappa z)$ varies slowly, the normalized differential conductance directly tracks the surface electronic structure:

$$\\frac{dI/dV}{I/V} \\approx \\frac{\\rho_s(\\mathbf{r}_0, E_F + eV)}{\\frac{1}{eV}\\int_0^{eV} \\rho_s(\\mathbf{r}_0, E_F + \\varepsilon)\\, d\\varepsilon}$$

## 2. Numerical Extraction Pipeline

\`\`\`python
import numpy as np
from scipy.signal import savgol_filter

def normalized_ldos(voltage: np.ndarray, current: np.ndarray) -> np.ndarray:
    smooth_i = savgol_filter(current, window_length=11, polyorder=3)
    di_dv = np.gradient(smooth_i, voltage)
    ratio = np.where(np.abs(smooth_i) > 1e-12, (di_dv * voltage) / smooth_i, 0.0)
    return ratio
\`\`\`

## 3. Experimental Application

Applying this pipeline across Conductive AFM and STM sweeps on FcC3, FcC5, and TCPBA monolayers cleanly resolves HOMO–LUMO gap narrowing induced by Pd and Cu metal doping.`,
            category: 'Surface Science & STM',
            tags: ['STM', 'Tersoff-Hamann', 'LDOS', 'LaTeX', 'Python'],
            featuredImage: GENERATED_IMAGES.stmChamber,
            referencesList: [
              'Tersoff, J., & Hamann, D. R. (1985). Theory of the scanning tunneling microscope. Physical Review B, 31(2), 805.',
              'Gautam, S. M. P., Malik, H., Meghwal, V., et al. (2025). Journal of Materials Chemistry C, 13, 4180–4190.',
            ],
            visibility: 'public',
            status: 'published',
            seoTitle: 'Tersoff–Hamann Tunneling Formalism & Quantitative STM I–V Extraction — Vikash Meghwal',
            seoDescription: 'Mathematical and computational guide to STM I–V spectroscopy and LDOS normalization by Vikash Meghwal.',
            publishedAt: new Date(),
          },
          {
            slug: 'ferrocenyl-smon-conductive-afm',
            title: 'Conductive AFM on Pd & Cu Doped Ferrocenyl Monolayers (FcC3, FcC5 & TCPBA)',
            contentType: 'scientific_article',
            excerpt:
              'Experimental synthesis, HOPG drop-casting protocols, and electronic-coupling transport findings published in Journal of Materials Chemistry C (2025).',
            body: `## 1. Molecular Monolayer Architecture

Self-assembled molecular ultra-thin films (SMONs) built from ferrocenyl derivatives (**FcC3**, **FcC5**) and **TCPBA** form well-ordered domains on freshly cleaved Highly Oriented Pyrolytic Graphite (HOPG). By introducing trace **Pd** and **Cu** dopants, we systematically modulate frontier orbital hybridization and lower the effective tunneling barrier across the monolayer.

## 2. Conductive AFM Measurement Protocol

- **Substrate Preparation**: Mechanical exfoliation of HOPG immediately prior to drop-casting to guarantee atomically flat terraces.
- **Topography & Current Mapping**: Simultaneous contact-mode height and current imaging on an Agilent AFM system, post-processed in **WSxM5**, **Igor Pro**, and **Origin**.
- **Transport Enhancement**: Statistically significant shifts in current–voltage histograms confirm stronger intermolecular electronic coupling and higher thin-film conductivity after Pd/Cu incorporation.`,
            category: 'Materials Science',
            tags: ['Ferrocenyl', 'C-AFM', 'HOPG', 'JMCC 2025'],
            featuredImage: GENERATED_IMAGES.ferrocenylSmon,
            referencesList: [
              'Gautam, S. M. P., Malik, H., Meghwal, V., Manoharan, S., Gurunarayanan, V., Ramapanicker, R., & Gopakumar, T. G. (2025). Journal of Materials Chemistry C, 13, 4180–4190.',
            ],
            visibility: 'public',
            status: 'published',
            publishedAt: new Date(),
          },
          {
            slug: 'lorenz-ising-fortran-solvers',
            title: 'Numerical Stability of Euler Forward vs RK4 on the 3D Lorenz Attractor & 2D Ising Lattice',
            contentType: 'scientific_article',
            excerpt:
              'Benchmarking chaotic divergence and critical ferromagnetic phase transitions ($T_c \\approx 2.269 J/k_B$) implemented from scratch in Fortran 90.',
            body: `## 1. The 3D Lorenz System

The coupled nonlinear equations governing atmospheric convection exhibit sensitive dependence on initial conditions for $\\sigma = 10$, $\\rho = 28$, $\\beta = 8/3$:

$$\\dot{x} = \\sigma(y - x), \\qquad \\dot{y} = x(\\rho - z) - y, \\qquad \\dot{z} = xy - \\beta z$$

While first-order Euler Forward rapidly accumulates phase-space energy drift unless $\\Delta t < 10^{-4}$, 4th-order Runge–Kutta (RK4) preserves the butterfly attractor geometry stably at $\\Delta t = 5 \\times 10^{-3}$.

## 2. 2D Ferromagnetic Ising Spin Lattice (50×50)

Using Metropolis Monte Carlo with periodic boundary conditions on $H = -J \\sum_{\\langle i,j \\rangle} s_i s_j$, our Fortran kernel captures sharp peaks in heat capacity $C_v(T)$ and magnetic susceptibility $\\chi_m(T)$ near Onsager’s exact critical point $T_c / (J/k_B) = 2 / \\ln(1 + \\sqrt{2}) \\approx 2.269$.`,
            category: 'Computational Physics',
            tags: ['Fortran', 'Lorenz Attractor', 'Ising Model', 'RK4'],
            featuredImage: GENERATED_IMAGES.lorenzIsing,
            referencesList: [
              'Onsager, L. (1944). Crystal Statistics. I. A Two-Dimensional Model with an Order-Disorder Transition. Physical Review, 65(3–4), 117.',
            ],
            visibility: 'public',
            status: 'published',
            publishedAt: new Date(),
          },
          {
            slug: 'surge-synergistic-solvation-report',
            title: 'SURGE 2023–24 Report: Role of Hydrophobicity in Synergistic Solvation',
            contentType: 'blog',
            excerpt:
              'Laboratory notes from the Biophysical Chemistry Research Group at IIT Kanpur on vacuum distillation, solvent purity, and NMR solvation dynamics.',
            body: `During the **SURGE 2023–24 Undergraduate Research Fellowship** under **Prof. Pratik Sen** at IIT Kanpur, I investigated why certain binary organic solvent mixtures solubilize target probes far more effectively than either pure component alone—a phenomenon known as **synergistic solvation**.

Key experimental takeaways:
- Trace water contamination drastically distorts hydrogen-bond donor/acceptor balance, making rigorous **vacuum distillation** indispensable prior to every spectroscopic run.
- Composition-swept **NMR chemical shifts** revealed preferential micro-heterogeneous clustering driven by solute hydrophobicity around co-solvent interfaces.`,
            category: 'Field Notes & Lab Reports',
            tags: ['SURGE', 'IIT Kanpur', 'NMR', 'Solvation'],
            featuredImage: GENERATED_IMAGES.cryoLab,
            referencesList: [],
            visibility: 'public',
            status: 'published',
            publishedAt: new Date(),
          },
        ])
        .onConflictDoNothing();

      // 11. Seed Vikash Meghwal's Real Timeline Records
      await db.insert(timelineRecords).values([
        {
          recordType: 'education',
          title: 'Ph.D. in Materials Science & Engineering',
          organization: 'The University of Texas at Austin (Texas Materials Institute & Oden Institute)',
          location: 'Austin, Texas, USA',
          startDate: '2025',
          endDate: 'Present',
          isCurrent: true,
          description:
            'Doctoral research combining surface science, atomic-scale scanning probe characterization, and high-throughput computational materials modeling.',
          highlights: ['Texas Materials Institute & Oden Institute', 'Surface Science & Molecular Electronics', 'Computational Materials Modeling'],
          sortOrder: 1,
          isPublic: true,
        },
        {
          recordType: 'career',
          title: 'Senior Research Associate',
          organization: 'Molecular Functional Materials Research Group, Dept. of Chemistry, IIT Kanpur',
          location: 'Kanpur, Uttar Pradesh, India',
          startDate: '2024',
          endDate: '2025',
          isCurrent: false,
          description:
            'Conducted Conductive AFM and scanning tunneling spectroscopy investigations on Pd and Cu doped ferrocenyl molecular monolayers (FcC3, FcC5, TCPBA) on HOPG under Prof. Thiruvancheril G. Gopakumar.',
          highlights: ['Co-authored Journal of Materials Chemistry C (2025)', 'Agilent AFM, WSxM5, Igor Pro & Origin pipelines', 'Band-gap tunability of doped SMONs'],
          sortOrder: 2,
          isPublic: true,
        },
        {
          recordType: 'education',
          title: 'BS-MS Dual Degree in Chemical Science',
          organization: 'Indian Institute of Technology (IIT) Kanpur',
          location: 'Kalyanpur, Kanpur, India',
          startDate: '2019',
          endDate: '2024',
          isCurrent: false,
          description:
            'Five-year integrated BS-MS degree spanning physical chemistry, quantum mechanics, surface spectroscopy, computational physics in Fortran, and experimental thesis work in molecular electronics.',
          highlights: ['Master’s Thesis with Prof. T. G. Gopakumar', 'Fortran Computational Physics with Prof. Mainak Sadhukhan', 'Bio-Nanoparticle Study with Dr. Nagma Praveen'],
          sortOrder: 3,
          isPublic: true,
        },
        {
          recordType: 'milestone',
          title: 'SURGE Undergraduate Research Fellow',
          organization: 'Biophysical Chemistry Research Group, IIT Kanpur (Prof. Pratik Sen)',
          location: 'Kanpur, India',
          startDate: '2023',
          endDate: '2024',
          isCurrent: false,
          description:
            'Selected for the competitive SURGE research fellowship to elucidate the structure and dynamics of synergistic mixed solvent systems via vacuum distillation and NMR spectroscopy.',
          highlights: ['Spectroscopic-grade organic solvent purification', 'NMR solvation-shell analysis', 'Hydrophobicity in synergistic solvation'],
          sortOrder: 4,
          isPublic: true,
        },
        {
          recordType: 'education',
          title: 'Higher Secondary Education (CBSE, Class XII)',
          organization: 'Lawrence and Mayo Public School',
          location: 'Ajmer, Rajasthan, India',
          startDate: '2017',
          endDate: '2018',
          isCurrent: false,
          description: 'Completed senior secondary science curriculum with distinction in Physics, Chemistry, and Mathematics prior to qualifying for IIT Kanpur.',
          highlights: ['Physics, Chemistry & Mathematics Track', 'IIT-JEE Advanced Qualifier'],
          sortOrder: 5,
          isPublic: true,
        },
        {
          recordType: 'milestone',
          title: 'First Place — District & State-Level Science Exhibition Awardee',
          organization: 'Government of India Science Exhibition (Hydraulic Pressure Engineering)',
          location: 'Bemina, Srinagar, Kashmir, India',
          startDate: '2015',
          endDate: '2016',
          isCurrent: false,
          description:
            'Awarded First Place at both District and State levels with a Government of India Cash Reward Bonus for designing and demonstrating a working hydraulic pressure engineering exhibit.',
          highlights: ['1st Place District & State Level', 'Cash Reward Bonus (Govt. of India)'],
          sortOrder: 6,
          isPublic: true,
        },
      ]);

      // 12. Seed Calendar Events
      const now = new Date();
      const plusDays = (d: number) => new Date(now.getTime() + d * 86400_000).toISOString();
      await db.insert(calendarEvents).values([
        {
          title: 'Texas Materials Institute Seminar: Surface Science & Molecular Monolayers',
          description: 'Research discussion on scanning probe conductivity measurements and doped molecular architectures.',
          startDate: plusDays(5),
          endDate: plusDays(5),
          location: 'UT Austin · Engineering Education & Research Center (EER)',
          category: 'seminar',
          visibility: 'public',
          reminderMinutes: 60,
        },
        {
          title: 'Oden Institute Computational Materials Workshop',
          description: 'High-throughput numerical solvers and DFT/STM spectroscopy data workflows.',
          startDate: plusDays(14),
          endDate: plusDays(15),
          location: 'UT Austin · Peter O’Donnell Jr. Building (POB)',
          category: 'conference',
          visibility: 'public',
          reminderMinutes: 1440,
        },
      ]);

      // 13. Seed Vikash Meghwal's Real Social & Web Accounts
      await db.insert(socialAccounts).values([
        { platform: 'GitHub', label: 'GitHub (@mevikash)', url: 'https://github.com/mevikash', icon: 'github', sortOrder: 1, isVisible: true },
        { platform: 'LinkedIn', label: 'LinkedIn (Vikash Meghwal)', url: 'https://www.linkedin.com/in/vikash-meghwal/', icon: 'linkedin', sortOrder: 2, isVisible: true },
        { platform: 'ResearchGate', label: 'ResearchGate', url: 'https://www.researchgate.net/profile/Vikash-Meghwal', icon: 'book-open', sortOrder: 3, isVisible: true },
        { platform: 'Google Sites', label: 'Google Sites Archive', url: 'https://sites.google.com/view/mevikash/home', icon: 'globe', sortOrder: 4, isVisible: true },
        { platform: 'Legacy Portfolio', label: 'AmVm Archive (GitHub Pages)', url: 'https://mevikash.github.io/AmVm/', icon: 'globe', sortOrder: 5, isVisible: true },
        { platform: 'X / Twitter', label: 'X / Twitter', url: 'https://twitter.com/daneil_radcliff', icon: 'globe', sortOrder: 6, isVisible: true },
      ]);

      // 14. Seed Reusable Page Builder Templates
      await db.insert(reusableTemplates).values([
        {
          name: 'Surface Science Experiment Monograph',
          kind: 'template',
          category: 'Research',
          description: 'Full-contrast narrative with STM/AFM spectroscopy block, 3D lattice model, and publication links.',
          schema: {
            sections: [
              {
                id: 'tpl_sec_1',
                name: 'Experimental Framing',
                columns: 1,
                visible: true,
                backgroundVariant: 'default',
                spacingY: 'lg',
                blocks: [
                  {
                    id: 'tpl_blk_1',
                    type: 'heading',
                    label: 'Program Title',
                    visible: true,
                    props: { kicker: 'Experimental Monograph', text: 'New Surface Science Investigation', level: 'h2' },
                    style: {},
                  },
                  {
                    id: 'tpl_blk_2',
                    type: 'rich_text',
                    label: 'Theoretical Formalism',
                    visible: true,
                    props: { markdown: 'Outline governing tunneling equations such as $I(V) \\propto \\int_0^{eV} \\rho_s(E_F + \\varepsilon) T(\\varepsilon, V, z)\\,d\\varepsilon$.' },
                    style: {},
                  },
                ],
              },
              {
                id: 'tpl_sec_2',
                name: 'Interactive 3D Lattice Specimen',
                columns: 1,
                visible: true,
                backgroundVariant: 'navy',
                spacingY: 'lg',
                blocks: [
                  {
                    id: 'tpl_blk_3',
                    type: 'model_3d',
                    label: '3D Lattice Explorer',
                    visible: true,
                    props: { preset: 'lattice', title: 'Interactive Atomic Lattice Specimen', caption: 'Drag to orbit the WebGL specimen.' },
                    style: {},
                  },
                ],
              },
            ],
          },
        },
        {
          name: 'Motion Showcase & Computational Code Layout',
          kind: 'template',
          category: 'Computational',
          description: 'Looping ambient video showcase paired with Fortran/Python solver code block.',
          schema: {
            sections: [
              {
                id: 'tpl_mot_1',
                name: 'Simulation Motion Reel',
                columns: 1,
                visible: true,
                backgroundVariant: 'navy',
                spacingY: 'lg',
                blocks: [
                  {
                    id: 'tpl_mot_vid',
                    type: 'video',
                    label: 'Simulation Reel',
                    visible: true,
                    props: { url: AMBIENT_VIDEOS.lorenzField, caption: 'Phase-space numerical simulation reel.' },
                    style: {},
                  },
                ],
              },
            ],
          },
        },
      ]);

      // 15. Seed Default AI Configuration & Welcome Notification
      await db.insert(aiConfigurations).values({
        provider: 'gemini',
        modelName: 'gemini-4-hydrogen',
        dailyLimit: 100,
        usageToday: 0,
        allowWritingAssist: true,
        allowSeoAssist: true,
        allowLayoutAssist: true,
        requireApprovalForAll: true,
        systemPromptOverride: '',
      });

      await db.insert(notifications).values({
        type: 'system',
        title: 'MEVIKASH Studio Initialized',
        message: 'Vikash Meghwal (mevikash) research archive, Armatrix-inspired layout, and looping media reels are ready.',
        severity: 'info',
        actionUrl: '/admin',
      });

      seeded = true;
    } catch (err) {
      seedPromise = null;
      console.error('Database seed error:', err);
      throw err;
    }
  })();

  return seedPromise;
}
