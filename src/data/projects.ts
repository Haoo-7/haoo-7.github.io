import { zh } from '../i18n/copy-zh';

export interface Project {
  id: string;
  name: string;
  kind: string;
  started: string;
  line: string;
  lineZh: string;
  problem: string;
  problemZh: string;
  does: string[];
  doesZh: readonly string[];
  stack: string;
  stackZh: string;
  status: string;
  statusZh: string;
  href: string;
}

// 托盘照片上按顺序每格放一个作品，剩下的格子留空
export const projects: Project[] = [
  {
    id: 'dayline',
    name: 'Dayline Journal',
    kind: 'Obsidian plugin',
    started: '2026-07',
    line: 'A visual journal for Obsidian: calendar, timeline, mood, memories, weather and photos in one place.',
    lineZh: zh.projects['dayline'].line,
    problem: 'At university I switched to Day One and gave up after five months. My journal lived on its servers, where AI couldn’t read it. When I moved it into Obsidian, I found it was a bare shell for keeping a journal: no photo calendar, no On This Day, no timeline.',
    problemZh: zh.projects['dayline'].why,
    does: [
      'Photo calendar: a whole month covered in my photos. An empty day nags at you, so you want to fill it in.',
      'Timeline: the journal stops being a folder of cold, dated files.',
      'Mood: a colour for each day, shown on the calendar too.',
      'Weather and photo EXIF: how wild the weather was that day, and when, on what and with which settings each photo was taken.',
    ],
    doesZh: zh.projects['dayline'].does,
    stack: 'TypeScript, on Obsidian desktop and mobile',
    stackZh: zh.projects['dayline'].builtWith,
    status: 'In the official Obsidian community plugin store. Search for Dayline Journal.',
    statusZh: zh.projects['dayline'].status,
    href: 'https://github.com/Haoo-7/Obsidian-Dayline',
  },
  {
    id: 'md2docx',
    name: 'md2docx-historypaper-skill',
    kind: 'Agent skill',
    started: '2026-10',
    line: 'Turns a history paper written in Markdown into a journal-ready Word file, footnotes and citations in place.',
    lineZh: zh.projects['md2docx'].line,
    problem: 'The first time an agent formatted one of my papers for a history journal, it took about two and a half hours and twelve wrong turns in Word’s XML.',
    problemZh: zh.projects['md2docx'].why,
    does: [
      'Builds the .docx in the house style of Historical Research: headings, abstract, body and fonts set the way the journal asks.',
      'Numbers footnotes ①② and restarts them on every page, then normalises citation style.',
      'Fills in missing page numbers from a local Zotero library when it is running, and lists what is still missing.',
    ],
    doesZh: zh.projects['md2docx'].does,
    stack: 'Python 3.10+, standard library only',
    stackZh: zh.projects['md2docx'].builtWith,
    status: 'Working, used on my own papers',
    statusZh: zh.projects['md2docx'].status,
    href: 'https://github.com/Haoo-7/md2docx-historypaper-skill',
  },
  {
    id: 'agent-recap',
    name: 'agent-recap',
    kind: 'Agent workflow',
    started: '2026-10',
    line: 'One way for every AI agent to sign off: what this round did, and what comes next.',
    lineZh: zh.projects['agent-recap'].line,
    problem: 'I run several coding agents on one machine, and each one ends a long reply differently. After a long session I couldn’t tell what had happened or what was next.',
    problemZh: zh.projects['agent-recap'].why,
    does: [
      'Adds the same closing two lines to every agent: a recap of this round, and the next step.',
      'Finds the agents installed on the machine and writes the rule where each one reads it, from CLAUDE.md to Cursor rules.',
      'Re-running updates in place; one command removes it everywhere.',
    ],
    doesZh: zh.projects['agent-recap'].does,
    stack: 'JavaScript (Node), no dependencies',
    stackZh: zh.projects['agent-recap'].builtWith,
    status: 'Working, 30+ agents supported',
    statusZh: zh.projects['agent-recap'].status,
    href: 'https://github.com/Haoo-7/agent-recap',
  },
  {
    id: 'epub-fixup',
    name: 'epub-fixup',
    kind: 'Agent skill',
    started: '2026-12',
    line: 'Repairs Chinese scholarly EPUBs so I can follow the footnotes and find my place again.',
    lineZh: zh.projects['epub-fixup'].line,
    problem: 'In Chinese academic and social science EPUBs, I kept finding missing or mixed-up footnotes, flattened contents, IDs that illegally started with digits, and path characters that broke in KOReader or WeChat Reading.',
    problemZh: zh.projects['epub-fixup'].why,
    does: [
      'Writes a separate EPUB 3.0 that passes EPUBCheck with zero errors and keeps the EPUB 2 toc.ncx for compatibility.',
      'Checks each reference against its footnote and checks that the backlink returns to the right place.',
      'Supports common readers, with optional bottom-of-page footnotes in KOReader and pop-up footnotes for personal uploads in WeChat Reading.',
    ],
    doesZh: zh.projects['epub-fixup'].does,
    stack: 'Python 3.9+, standard-library validation and packaging, optional batch processing, Agent Skill',
    stackZh: zh.projects['epub-fixup'].builtWith,
    status: 'Open source and ready to use, with synthetic test fixtures.',
    statusZh: zh.projects['epub-fixup'].status,
    href: 'https://github.com/Haoo-7/epub-fixup',
  },
  {
    id: 'bd2-voice-restore',
    name: 'BD2VoiceRestore',
    kind: 'BepInEx plugin',
    started: '2026-12',
    line: 'Brings the original Japanese voice actors back to BrownDust2’s standalone PC client.',
    lineZh: zh.projects['bd2-voice-restore'].line,
    problem: 'With the 3.5 anniversary release, I found that the standalone PC client had replaced 80 of its 88 Japanese character voice packs with 1.4 KB stubs.',
    problemZh: zh.projects['bd2-voice-restore'].why,
    does: [
      'Points Unity Addressables to the official CDN at runtime to restore the original voices and keep the standalone client’s visuals intact.',
      'Adds Original, Mixed and Official voice pack choices under Settings → Language.',
      'Leaves game files untouched and ships no old audio. Remove the plugin folder to uninstall.',
    ],
    doesZh: zh.projects['bd2-voice-restore'].does,
    stack: 'C#, BepInEx 5 (x64), Unity Addressables',
    stackZh: zh.projects['bd2-voice-restore'].builtWith,
    status: 'v1.2.4 released for the standalone PC client.',
    statusZh: zh.projects['bd2-voice-restore'].status,
    href: 'https://github.com/Haoo-7/BD2VoiceRestore',
  },
  {
    id: 'cnki-paper-pipeline',
    name: 'workbuddy-cnki-paper-pipeline',
    kind: 'Agent skill',
    started: '2026-10',
    line: 'Takes a research topic from CNKI search to readable full texts in Zotero and ima.',
    lineZh: zh.projects['cnki-paper-pipeline'].line,
    problem: 'While gathering sources for my history papers, I ran into downloads intercepted by the download manager, files that only looked like PDFs, and citation details scattered across detail pages. Changing link tokens broke deduplication, and imports into Zotero and ima could not be rolled back.',
    problemZh: zh.projects['cnki-paper-pipeline'].why,
    does: [
      'Deduplicates by a composite key and checks the %PDF- header on each download.',
      'Collects volume, issue, page numbers and citation counts from CNKI.',
      'Writes the right fields for journal articles, theses and books in both libraries, with safeguards for reruns.',
    ],
    doesZh: zh.projects['cnki-paper-pipeline'].does,
    stack: 'Python 3.10+, standard library only, Agent Skill. Tested with Zotero 7.',
    stackZh: zh.projects['cnki-paper-pipeline'].builtWith,
    status: 'Used to organise the sources for my own history papers.',
    statusZh: zh.projects['cnki-paper-pipeline'].status,
    href: 'https://github.com/Haoo-7/workbuddy-cnki-paper-pipeline',
  },
];

// 切割垫照片上的托盘格子坐标，按作品的展示顺序排列。
export const trayCells = [
  { n: '01', l: 132, t: 215, w: 122, h: 137 },
  { n: '02', l: 266, t: 215, w: 123, h: 137 },
  { n: '03', l: 397, t: 215, w: 126, h: 137 },
  { n: '04', l: 132, t: 359, w: 122, h: 135, lower: true },
  { n: '05', l: 266, t: 359, w: 123, h: 135, lower: true },
  { n: '06', l: 397, t: 359, w: 126, h: 135, lower: true },
];
export const emptyCells = Math.max(0, trayCells.length - projects.length);
const firstEmptyCell = trayCells[projects.length]?.n;
const lastCell = trayCells[trayCells.length - 1].n;
export const laterCells = emptyCells > 1 ? `${firstEmptyCell}–${lastCell}` : firstEmptyCell;
