#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

const CONFIG_DIR = path.join(os.homedir(), '.timeblocks');
const BLOCKS_DIR = path.join(CONFIG_DIR, 'days');
const TEMPLATES_FILE = path.join(CONFIG_DIR, 'templates.json');

interface TimeBlock {
  id: string;
  start: string; // HH:MM
  end: string;   // HH:MM
  title: string;
  type: 'deep' | 'shallow' | 'break' | 'meeting' | 'personal';
  done?: boolean;
}

interface DayPlan {
  date: string;
  blocks: TimeBlock[];
}

interface Templates {
  [name: string]: TimeBlock[];
}

const COLORS = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  bgBlue: '\x1b[44m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgMagenta: '\x1b[45m',
  bgCyan: '\x1b[46m',
};

const TYPE_COLORS: Record<string, string> = {
  deep: COLORS.blue,
  shallow: COLORS.cyan,
  break: COLORS.green,
  meeting: COLORS.yellow,
  personal: COLORS.magenta,
};

const TYPE_ICONS: Record<string, string> = {
  deep: '🎯',
  shallow: '📧',
  break: '☕',
  meeting: '👥',
  personal: '🏠',
};

function ensureConfig(): void {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
  if (!fs.existsSync(BLOCKS_DIR)) {
    fs.mkdirSync(BLOCKS_DIR, { recursive: true });
  }
  if (!fs.existsSync(TEMPLATES_FILE)) {
    const defaultTemplates: Templates = {
      default: [
        { id: '1', start: '09:00', end: '11:00', title: 'Deep Work', type: 'deep' },
        { id: '2', start: '11:00', end: '11:15', title: 'Break', type: 'break' },
        { id: '3', start: '11:15', end: '12:30', title: 'Shallow Work', type: 'shallow' },
        { id: '4', start: '12:30', end: '13:30', title: 'Lunch', type: 'break' },
        { id: '5', start: '13:30', end: '15:30', title: 'Deep Work', type: 'deep' },
        { id: '6', start: '15:30', end: '15:45', title: 'Break', type: 'break' },
        { id: '7', start: '15:45', end: '17:00', title: 'Meetings/Shallow', type: 'shallow' },
      ],
    };
    fs.writeFileSync(TEMPLATES_FILE, JSON.stringify(defaultTemplates, null, 2));
  }
}

function getDateString(date: Date = new Date()): string {
  return date.toISOString().split('T')[0];
}

function getDayFile(date: string): string {
  return path.join(BLOCKS_DIR, `${date}.json`);
}

function loadDay(date: string): DayPlan {
  ensureConfig();
  const file = getDayFile(date);
  if (fs.existsSync(file)) {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  }
  return { date, blocks: [] };
}

function saveDay(plan: DayPlan): void {
  fs.writeFileSync(getDayFile(plan.date), JSON.stringify(plan, null, 2));
}

function loadTemplates(): Templates {
  ensureConfig();
  return JSON.parse(fs.readFileSync(TEMPLATES_FILE, 'utf-8'));
}

function generateId(): string {
  return Date.now().toString(36);
}

function parseTime(time: string): { hours: number; minutes: number } {
  const [hours, minutes] = time.split(':').map(Number);
  return { hours, minutes };
}

function timeToMinutes(time: string): number {
  const { hours, minutes } = parseTime(time);
  return hours * 60 + minutes;
}

function formatDuration(startTime: string, endTime: string): string {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}

function isCurrentBlock(block: TimeBlock): boolean {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return currentMinutes >= timeToMinutes(block.start) && currentMinutes < timeToMinutes(block.end);
}

function add(start: string, end: string, title: string, type: TimeBlock['type'] = 'deep'): void {
  const today = getDateString();
  const plan = loadDay(today);
  
  const block: TimeBlock = {
    id: generateId(),
    start,
    end,
    title,
    type,
  };
  
  plan.blocks.push(block);
  plan.blocks.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
  saveDay(plan);
  
  console.log(`${COLORS.green}✓ Added block:${COLORS.reset} ${TYPE_ICONS[type]} ${title}`);
  console.log(`  ${start} - ${end} (${formatDuration(start, end)})`);
}

function view(dateStr?: string): void {
  const date = dateStr || getDateString();
  const plan = loadDay(date);
  
  const isToday = date === getDateString();
  const displayDate = new Date(date + 'T00:00:00').toLocaleDateString('en-US', { 
    weekday: 'long', 
    month: 'short', 
    day: 'numeric' 
  });
  
  console.log(`\n${COLORS.bright}📅 ${displayDate}${isToday ? ' (Today)' : ''}${COLORS.reset}\n`);
  
  if (plan.blocks.length === 0) {
    console.log(`${COLORS.dim}No blocks planned. Use 'tb add' or 'tb template' to get started.${COLORS.reset}`);
    return;
  }
  
  // Calculate totals by type
  const totals: Record<string, number> = {};
  
  plan.blocks.forEach(block => {
    const color = TYPE_COLORS[block.type];
    const icon = TYPE_ICONS[block.type];
    const duration = formatDuration(block.start, block.end);
    const current = isToday && isCurrentBlock(block);
    const doneMarker = block.done ? `${COLORS.green}✓${COLORS.reset} ` : '';
    const currentMarker = current ? `${COLORS.bgBlue} NOW ${COLORS.reset} ` : '';
    
    const durationMins = timeToMinutes(block.end) - timeToMinutes(block.start);
    totals[block.type] = (totals[block.type] || 0) + durationMins;
    
    console.log(`${currentMarker}${doneMarker}${COLORS.dim}${block.start}-${block.end}${COLORS.reset} ${icon} ${color}${block.title}${COLORS.reset} ${COLORS.dim}(${duration})${COLORS.reset}`);
  });
  
  console.log(`\n${COLORS.dim}─────────────────────────────${COLORS.reset}`);
  
  // Show summary
  const deepMinutes = totals.deep || 0;
  const totalMinutes = Object.values(totals).reduce((a, b) => a + b, 0);
  const deepPercent = totalMinutes > 0 ? Math.round((deepMinutes / totalMinutes) * 100) : 0;
  
  console.log(`Deep work: ${formatDuration('00:00', `${Math.floor(deepMinutes / 60)}:${deepMinutes % 60}`)} (${deepPercent}%)`);
}

function now(): void {
  const today = getDateString();
  const plan = loadDay(today);
  
  const currentBlock = plan.blocks.find(isCurrentBlock);
  
  if (currentBlock) {
    const remaining = timeToMinutes(currentBlock.end) - (new Date().getHours() * 60 + new Date().getMinutes());
    
    console.log(`\n${TYPE_ICONS[currentBlock.type]} ${COLORS.bright}${currentBlock.title}${COLORS.reset}`);
    console.log(`${COLORS.dim}${currentBlock.start} - ${currentBlock.end}${COLORS.reset}`);
    console.log(`\n⏱️  ${remaining}m remaining`);
    
    // Find next block
    const nextIdx = plan.blocks.indexOf(currentBlock) + 1;
    if (nextIdx < plan.blocks.length) {
      const next = plan.blocks[nextIdx];
      console.log(`\n${COLORS.dim}Next: ${TYPE_ICONS[next.type]} ${next.title} at ${next.start}${COLORS.reset}`);
    }
  } else {
    console.log(`${COLORS.dim}No block scheduled right now.${COLORS.reset}`);
    
    // Find next block
    const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
    const next = plan.blocks.find(b => timeToMinutes(b.start) > nowMinutes);
    
    if (next) {
      const untilNext = timeToMinutes(next.start) - nowMinutes;
      console.log(`\nNext: ${TYPE_ICONS[next.type]} ${next.title} in ${untilNext}m (${next.start})`);
    }
  }
}

function done(blockId: string): void {
  const today = getDateString();
  const plan = loadDay(today);
  
  const block = plan.blocks.find(b => b.id === blockId || b.id.startsWith(blockId));
  
  if (!block) {
    console.log(`${COLORS.red}Block not found.${COLORS.reset}`);
    return;
  }
  
  block.done = !block.done;
  saveDay(plan);
  
  if (block.done) {
    console.log(`${COLORS.green}✓ Completed:${COLORS.reset} ${block.title}`);
  } else {
    console.log(`${COLORS.yellow}↩ Unmarked:${COLORS.reset} ${block.title}`);
  }
}

function applyTemplate(templateName: string = 'default', dateStr?: string): void {
  const templates = loadTemplates();
  const template = templates[templateName];
  
  if (!template) {
    console.log(`${COLORS.red}Template not found: ${templateName}${COLORS.reset}`);
    console.log(`Available: ${Object.keys(templates).join(', ')}`);
    return;
  }
  
  const date = dateStr || getDateString();
  const plan: DayPlan = {
    date,
    blocks: template.map(b => ({ ...b, id: generateId(), done: false })),
  };
  
  saveDay(plan);
  console.log(`${COLORS.green}✓ Applied template:${COLORS.reset} ${templateName}`);
  view(date);
}

function clear(dateStr?: string): void {
  const date = dateStr || getDateString();
  const plan: DayPlan = { date, blocks: [] };
  saveDay(plan);
  console.log(`${COLORS.green}✓ Cleared all blocks for ${date}${COLORS.reset}`);
}

function stats(days: number = 7): void {
  const totals: Record<string, number> = {};
  let totalDays = 0;
  
  for (let i = 0; i < days; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const dateStr = getDateString(date);
    const plan = loadDay(dateStr);
    
    if (plan.blocks.length > 0) {
      totalDays++;
      plan.blocks.forEach(block => {
        const duration = timeToMinutes(block.end) - timeToMinutes(block.start);
        totals[block.type] = (totals[block.type] || 0) + duration;
      });
    }
  }
  
  console.log(`\n${COLORS.bright}📊 Time Block Stats (last ${days} days)${COLORS.reset}\n`);
  
  if (totalDays === 0) {
    console.log(`${COLORS.dim}No data yet. Start planning with: tb template${COLORS.reset}`);
    return;
  }
  
  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);
  
  Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .forEach(([type, minutes]) => {
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      const percent = Math.round((minutes / grandTotal) * 100);
      const bar = '█'.repeat(Math.round(percent / 5)) + '░'.repeat(20 - Math.round(percent / 5));
      
      console.log(`${TYPE_ICONS[type]} ${TYPE_COLORS[type]}${type.padEnd(10)}${COLORS.reset} ${bar} ${hours}h ${mins}m (${percent}%)`);
    });
  
  console.log(`\n${COLORS.dim}Days tracked: ${totalDays}${COLORS.reset}`);
}

function showHelp(): void {
  console.log(`
${COLORS.bright}TimeBlocks${COLORS.reset} - Time blocking scheduler

${COLORS.cyan}PLANNING${COLORS.reset}
  tb                            View today's blocks
  tb add 09:00 11:00 "title"    Add a block
  tb add 14:00 16:00 "title" deep   Add with type
  tb template [name]            Apply a template
  tb clear                      Clear today's blocks

${COLORS.cyan}TYPES${COLORS.reset}
  🎯 deep      Deep work (coding, writing)
  📧 shallow   Shallow work (email, admin)
  ☕ break     Breaks and lunch
  👥 meeting   Meetings and calls
  🏠 personal  Personal time

${COLORS.cyan}TRACKING${COLORS.reset}
  tb now                        What should I be doing?
  tb done <id>                  Mark block as done
  tb stats [days]               View time allocation

${COLORS.cyan}EXAMPLES${COLORS.reset}
  tb template                   Start with default day
  tb add 10:00 12:00 "API work" deep
  tb now
  tb done abc123

${COLORS.dim}Data stored in ~/.timeblocks/${COLORS.reset}
`);
}

// Main CLI
const args = process.argv.slice(2);
const command = args[0];

if (!command) {
  view();
} else if (command === 'help' || command === '--help' || command === '-h') {
  showHelp();
} else if (command === 'add' || command === 'a') {
  if (args.length < 4) {
    console.log(`${COLORS.red}Usage: tb add <start> <end> "title" [type]${COLORS.reset}`);
    console.log(`${COLORS.dim}Example: tb add 09:00 11:00 "Deep work" deep${COLORS.reset}`);
  } else {
    const type = (args[4] as TimeBlock['type']) || 'deep';
    add(args[1], args[2], args[3], type);
  }
} else if (command === 'view' || command === 'v') {
  view(args[1]);
} else if (command === 'now' || command === 'n') {
  now();
} else if (command === 'done' || command === 'd') {
  if (!args[1]) {
    console.log(`${COLORS.red}Usage: tb done <block-id>${COLORS.reset}`);
  } else {
    done(args[1]);
  }
} else if (command === 'template' || command === 't') {
  applyTemplate(args[1], args[2]);
} else if (command === 'clear') {
  clear(args[1]);
} else if (command === 'stats' || command === 's') {
  stats(parseInt(args[1] || '7', 10));
} else {
  showHelp();
}
