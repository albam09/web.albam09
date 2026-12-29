import test from 'node:test';
import assert from 'node:assert/strict';
import {synchronizeHomeBbs, updateHomeSitemapLastmod} from '../home-bbs-preview.mjs';

const row=(id,date='2026-12-28',title=`기사 ${id}`)=>`<a class="bbs-row" data-bbs-row="" data-article-region="karaoke1" href="/bbs/${id}/"><span class="bbs-no">${id}</span><span class="bbs-cat">상무지구</span><span class="bbs-title">${title}</span><time class="bbs-date" datetime="${date}">${date.slice(5).replace('-', '.')}</time></a>`;
const archive=(path,rows)=>({path,html:`<nav class="bbs-intent-hub bbs-region-filter"><a href="/bbs/">전체 (6)</a><a href="/bbs/region/karaoke1/">상무지구 (6)</a><a href="/bbs/region/karaoke2/">광천동 (6)</a></nav><div>${rows.join('')}</div>`});
const pages=[archive('bbs/index.html',['120','119','118','117','116','115'].map(x=>row(x))),archive('bbs/page2/index.html',['114','113','112'].map(x=>row(x)))];
const previewItem=id=>`<a class="home-bbs-item" data-article-region="karaoke1" href="/bbs/${id}/"><span class="cat">상무지구</span><span class="title">기사 ${id}</span><time datetime="2026-12-28">12.28</time></a>`;
const home=`<main><p>다른 영역</p><section class="home-bbs-preview" data-bbs-region="all"><details><summary>최신 기사</summary><div><div class="home-bbs-list">${['105','104','103','102','101','100'].map(previewItem).join('')}</div><nav><a href="/bbs/">전체 기사 6개 보기 ›</a></nav></div></details></section><p>지도</p></main>`;
const excludedIds=new Set(['118']);
const run=(overrides={})=>synchronizeHomeBbs({homeHtml:home,archivePages:pages,hasArticle:()=>true,excludedIds,...overrides});
const section=html=>html.match(/<section\b(?=[^>]*data-bbs-region=["']all["'])[^>]*>[\s\S]*?<\/section>/)?.[0];
const tags=html=>[...html.matchAll(/<\/?([a-z][a-z0-9-]*)\b[^>]*>/gi)].map(m=>(m[0][1]==='/'?'/':'')+m[1].toLowerCase());

test('archive rows drive six latest eligible items and consistent totals',()=>{
  const out=run();
  assert.equal(out.total,9);
  assert.deepEqual(out.latest.map(a=>a.id),['120','119','117','116','115','114']);
  assert.match(out.homeHtml,/전체 기사 9개 보기/);
  for(const p of out.archivePages){
    assert.match(p.html,/전체 \(9\)/);
    assert.match(p.html,/상무지구 \(9\)/);
    assert.match(p.html,/광천동 \(0\)/);
  }
  assert.equal(out.homeHtml.replace(section(out.homeHtml),''),home.replace(section(home),''));
  assert.deepEqual(tags(section(out.homeHtml)),tags(section(home)));
});

test('a newly published archive row appears on the next build',()=>{
  const fresh=row('121','2026-12-30','새 기사 &amp; 안내');
  const updated=pages.map((p,i)=>i?p:{...p,html:p.html.replace(row('120'),fresh+row('120'))});
  const out=run({archivePages:updated});
  assert.equal(out.total,10);
  assert.equal(out.latest[0].id,'121');
  assert.match(out.homeHtml,/새 기사 &amp; 안내/);
  assert.doesNotMatch(out.homeHtml,/새 기사 &amp;amp; 안내/);
});

test('duplicate rows are not counted twice and missing listed pages stop the build',()=>{
  const dup=pages.map((p,i)=>i?p:{...p,html:p.html.replace(row('120'),row('120')+row('120'))});
  assert.equal(run({archivePages:dup}).total,9);
  assert.throws(()=>run({hasArticle:id=>id!=='120'}),/Listed article is missing: 120/);
});

test('homepage lastmod advances only to an actual selected article modification',()=>{
  const map='<urlset><url><loc>https://albam09.com/</loc><lastmod>2026-12-25</lastmod></url><url><loc>https://albam09.com/bbs/120/</loc><lastmod>2026-12-28T16:03:41Z</lastmod></url></urlset>';
  const out=updateHomeSitemapLastmod(map,[{id:'120'}]);
  assert.match(out,/<loc>https:\/\/albam09\.com\/<\/loc><lastmod>2026-12-28T16:03:41Z<\/lastmod>/);
  assert.equal(updateHomeSitemapLastmod(map,[{id:'999'}]),map);
  assert.equal(updateHomeSitemapLastmod(out,[{id:'120'}]),out);
});

