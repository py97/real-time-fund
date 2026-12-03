import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(process.cwd(), 'content', 'docs');

function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: raw };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) data[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim();
  }
  return { data, body: raw.slice(m[0].length) };
}

function walk(dir, base = '') {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = base ? base + '/' + name : name;
    if (fs.statSync(full).isDirectory()) {
      out.push(...walk(full, rel));
    } else if (name.endsWith('.md')) {
      const raw = fs.readFileSync(full, 'utf8');
      const { data, body } = parseFrontmatter(raw);
      const slug = rel.replace(/\.md$/, '').split('/');
      out.push({
        slug,
        path: rel,
        title: data.title || slug[slug.length - 1],
        label: data.sidebar_label || data.title || slug[slug.length - 1],
        position: Number(data.sidebar_position || 999),
        group: slug.length > 1 ? slug[0] : ''
      });
    }
  }
  return out;
}

export function getAllDocs() {
  const all = walk(ROOT);
  return all.sort((a, b) => {
    if (a.group !== b.group) return a.group.localeCompare(b.group);
    return a.position - b.position;
  });
}

export function getDocBySlug(slugArr) {
  const rel = (slugArr || []).join('/') + '.md';
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return null;
  const raw = fs.readFileSync(full, 'utf8');
  const { data, body } = parseFrontmatter(raw);
  return {
    title: data.title || (slugArr || []).join('/'),
    label: data.sidebar_label || data.title || '',
    body
  };
}

export const GROUP_TITLES = {
  '': '总览',
  guide: '使用指南',
  cli: '命令行工具'
};