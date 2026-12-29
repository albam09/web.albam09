// Synchronize only existing BBS preview content and existing archive counts.
// The archive rows are the source of truth: taxonomy can contain entries that
// are not listed, and the old hard-coded count can lag behind new articles.
const text = value => String(value ?? '')
  .replace(/<[^>]*>/g, '')
  .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (all, entity) => {
    const key = entity.toLowerCase();
    const named = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '};
    if (Object.hasOwn(named, key)) return named[key];
    const code = key.startsWith('#x') ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
    return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  }).replace(/\s+/g, ' ').trim();

const esc = value => String(value ?? '').replace(/[&<>"']/g,
  char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1];
const span = (html, name) => html.match(new RegExp(`<span\\b(?=[^>]*\\bclass=["'][^"']*\\b${name}\\b)[^>]*>([\\s\\S]*?)<\\/span>`, 'i'))?.[1];

export function synchronizeHomeBbs({homeHtml, archivePages, hasArticle, excludedIds = new Set(), limit = 6}) {
  if (!Array.isArray(archivePages) || !archivePages.length || typeof hasArticle !== 'function') {
    throw new Error('[home-bbs] Archive pages and article existence check are required');
  }
  const seen = new Set(), articles = [];
  for (const page of archivePages) {
    if (typeof page.html !== 'string') throw new Error('[home-bbs] Missing archive HTML: '+page.path);
    const rows = [...page.html.matchAll(/<a\b(?=[^>]*\bdata-bbs-row(?:\s*=|\s|>))[^>]*>[\s\S]*?<\/a>/gi)];
    if (!rows.length) throw new Error('[home-bbs] No article rows found in '+page.path);
    for (const [row] of rows) {
      const opening = row.match(/^<a\b[^>]*>/i)?.[0] || '';
      const id = attr(opening, 'href')?.match(/^\/bbs\/(\d+)\/$/)?.[1];
      if (!id) throw new Error('[home-bbs] Archive row has an invalid article URL in '+page.path);
      if (seen.has(id)) continue;
      if (!hasArticle(id)) throw new Error('[home-bbs] Listed article is missing: '+id);
      const title = text(span(row, 'bbs-title'));
      const category = text(span(row, 'bbs-cat'));
      const region = attr(opening, 'data-article-region') || 'index';
      const time = row.match(/<time\b[^>]*>[\s\S]*?<\/time>/i)?.[0] || '';
      const date = attr(time, 'datetime') || '';
      if (!title || !category || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[a-z0-9-]+$/.test(region)) {
        throw new Error('[home-bbs] Incomplete article row: '+id);
      }
      seen.add(id);
      articles.push({id, title, category, region, date, order: articles.length});
    }
  }
  // Preserve the archive's order within the same calendar day.
  const latest = articles.filter(a => !excludedIds.has(a.id))
    .sort((a,b) => b.date.localeCompare(a.date) || a.order-b.order).slice(0, limit);
  if (!latest.length) throw new Error('[home-bbs] No eligible articles for homepage preview');
  const items = latest.map(a => `<a class="home-bbs-item" data-article-region="${esc(a.region)}" href="/bbs/${esc(a.id)}/"><span class="cat">${esc(a.category)}</span><span class="title">${esc(a.title)}</span><time datetime="${esc(a.date)}">${esc(a.date.slice(5).replace('-', '.'))}</time></a>`).join('');
  const sectionRe = /<section\b(?=[^>]*\bdata-bbs-region=["']all["'])[^>]*>[\s\S]*?<\/section>/gi;
  const sections = [...homeHtml.matchAll(sectionRe)];
  if (sections.length !== 1) throw new Error('[home-bbs] Expected one homepage preview');
  let section = sections[0][0];
  const listRe = /(<div\b[^>]*\bclass=["']home-bbs-list["'][^>]*>)[\s\S]*?(<\/div>\s*<nav\b)/i;
  const countRe = /(<a\b[^>]*\bhref=["']\/bbs\/["'][^>]*>\s*전체 기사\s*)\d+(개 보기\s*›\s*<\/a>)/i;
  if (!listRe.test(section) || !countRe.test(section)) throw new Error('[home-bbs] Homepage preview markup changed');
  section = section.replace(listRe, (_all, start, end) => start+items+end)
    .replace(countRe, (_all, start, end) => start+articles.length+end);
  const nextHome = homeHtml.replace(sectionRe, () => section);
  const regionCounts = articles.reduce((counts, article) => {
    counts[article.region] = (counts[article.region] || 0) + 1;
    return counts;
  }, Object.create(null));
  const nextArchives = archivePages.map(page => {
    const filterRe = /<nav\b(?=[^>]*\bclass=["'][^"']*\bbbs-region-filter\b)[^>]*>[\s\S]*?<\/nav>/gi;
    let matched = 0;
    const html = page.html.replace(filterRe, filter => filter.replace(
      /(<a\b[^>]*\bhref=["']\/bbs\/["'][^>]*>\s*전체\s*\()\d+(\)\s*<\/a>)/i,
      (_all, start, end) => { matched++; return start+articles.length+end; }
    ).replace(
      /(<a\b[^>]*\bhref=["']\/bbs\/region\/([a-z0-9-]+)\/["'][^>]*>[^<]*?\()\d+(\)\s*<\/a>)/gi,
      (_all, start, region, end) => start+(regionCounts[region] || 0)+end
    ));
    if (matched !== 1) throw new Error('[home-bbs] Archive total marker missing or duplicated: '+page.path);
    return {...page, html};
  });
  return {homeHtml: nextHome, archivePages: nextArchives, total: articles.length, regionCounts, latest};
}

// Use an actual listed article's lastmod rather than the build time.
export function updateHomeSitemapLastmod(sitemap, latest) {
  const selected = new Set(latest.map(a => `https://albam09.com/bbs/${a.id}/`));
  const entries = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].map(m => m[0]);
  const times = entries.filter(e => selected.has(e.match(/<loc>([^<]+)<\/loc>/)?.[1]))
    .map(e => e.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]).filter(d => d && Number.isFinite(Date.parse(d)));
  if (!times.length) return sitemap;
  const latestModified = times.sort((a,b) => Date.parse(b)-Date.parse(a))[0];
  let count = 0;
  const next = sitemap.replace(/<url>[\s\S]*?<\/url>/g, entry => {
    if (entry.match(/<loc>([^<]+)<\/loc>/)?.[1] !== 'https://albam09.com/') return entry;
    count++;
    if (!/<lastmod>[^<]+<\/lastmod>/.test(entry)) return entry.replace('</loc>', '</loc><lastmod>'+latestModified+'</lastmod>');
    return entry.replace(/<lastmod>([^<]+)<\/lastmod>/, (all, old) =>
      Number.isFinite(Date.parse(old)) && Date.parse(old) >= Date.parse(latestModified) ? all : '<lastmod>'+latestModified+'</lastmod>');
  });
  if (count !== 1) throw new Error('[home-bbs] Homepage sitemap entry missing or duplicated');
  return next;
}

