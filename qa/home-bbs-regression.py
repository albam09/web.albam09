import hashlib
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

base=Path('baseline/dist')
changed=Path('candidate/dist')
out=Path('qa-artifacts')
out.mkdir(exist_ok=True)
section=re.compile(r'<section\b(?=[^>]*data-bbs-region=["\']all["\'])[^>]*>[\s\S]*?</section>', re.I)
def read(root,name): return (root/name).read_text(encoding='utf8')
def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def without_preview(value):
    result,count=section.subn('<section data-bbs-region="all"></section>',value)
    assert count==1
    return result
assert without_preview(read(base,'index.html'))==without_preview(read(changed,'index.html')), 'Unrelated homepage HTML changed'
for directory in ['css','js','map']:
    before={p.relative_to(base):digest(p) for p in (base/directory).rglob('*') if p.is_file()}
    after={p.relative_to(changed):digest(p) for p in (changed/directory).rglob('*') if p.is_file()}
    assert before==after, f'Protected {directory} assets changed'
for file in ['data/public-venues.json','data/public-venues.js']+[f'page/karaoke{i}/index.html' for i in range(1,9)]+['page/room/index.html']:
    assert digest(base/file)==digest(changed/file), f'Protected region/data changed: {file}'
archive_files=[p for p in (changed/'bbs').glob('page*/index.html') if re.fullmatch(r'page\d+',p.parent.name)]
archive_names=['bbs/index.html']+[str(p.relative_to(changed)) for p in sorted(archive_files,key=lambda p:int(p.parent.name[4:]))]
for name in archive_names:
    nav=re.compile(r'<nav\b(?=[^>]*class="[^"]*\bbbs-region-filter\b)[^>]*>[\s\S]*?</nav>',re.I)
    normalize=lambda s: nav.sub(lambda m:re.sub(r'\(\d+\)(?=\s*</a>)','(COUNT)',m.group(0)),s)
    assert normalize(read(base,name))==normalize(read(changed,name)), f'Unexpected archive modification: {name}'
print('PASS: homepage outside preview, CSS/JS/maps, venues, region pages, archive structure', flush=True)

# Verify the latest links and counts against every listed archive page.
articles=[]
seen=set()
regions={}
for name in archive_names:
    for m in re.finditer(r'<a\b(?=[^>]*\bdata-bbs-row(?:\s*=|\s|>))[^>]*>[\s\S]*?</a>',read(changed,name),re.I):
        row=m.group(0)
        ident=re.search(r'href="/bbs/(\d+)/"',row)
        date=re.search(r'<time\b[^>]*datetime="(\d{4}-\d{2}-\d{2})"',row)
        assert ident and date,(name,row[:100])
        region=re.search(r'data-article-region="([^"]+)"',row)
        assert region,(name,row[:100])
        if ident.group(1) not in seen:
            seen.add(ident.group(1)); articles.append((date.group(1),len(articles),ident.group(1)))
            regions[region.group(1)]=regions.get(region.group(1),0)+1
expected=[x[2] for x in sorted(articles,key=lambda x:(-int(x[0].replace('-','')),x[1])) if x[2] not in {'036','344','360','362'}][:6]
home_section=section.search(read(changed,'index.html')).group(0)
actual=re.findall(r'<a\b(?=[^>]*class="home-bbs-item")[^>]*href="/bbs/(\d+)/"',home_section)
assert actual==expected,(actual,expected)
assert f'전체 기사 {len(seen)}개 보기' in home_section,(len(seen),home_section[-300:])
print('PASS: homepage latest',','.join(actual),'article count',len(seen),flush=True)

for name in archive_names:
    labels=re.findall(r'<a href="/bbs/region/([a-z0-9-]+)/">[^<]*?\((\d+)\)</a>',read(changed,name))
    assert labels,name
    for region,total in labels:
        assert int(total)==regions.get(region,0),(name,region,total,regions.get(region,0))
print('PASS: regional archive counts',regions,flush=True)
assert read(base,'index.html')==read(changed,'index.html'),'Homepage was unexpectedly changed'



def coords(page):
    return page.evaluate('''() => ['.site-menu-host','.rotating-list-container','#nearest-open-button','.home-bbs-preview summary'].map(s=>{let e=document.querySelector(s);if(!e)return null;let r=e.getBoundingClientRect(),c=getComputedStyle(e);return [s,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),c.fontSize,c.color,c.display]})''')
def nearest(page):
    page.locator('#nearest-open-button').click()
    page.wait_for_selector('.nearest-item .nearest-dist',timeout=20000)
    rows=page.evaluate('''() => [...document.querySelectorAll('.nearest-item')].map(e=>({href:e.getAttribute('href'),distance:e.querySelector('.nearest-dist')?.textContent.trim(),region:e.querySelector('.nearest-meta')?.textContent.trim(),name:e.querySelector('.nearest-name')?.textContent.trim()}))''')
    assert 0 < len(rows) <= 12 and all(r['href'].startswith('tel:') for r in rows), rows
    assert all(r['distance'] and '전' not in r['distance'] for r in rows),rows
    values=[]
    for r in rows:
        m=re.search(r'([\d.]+)\s*(km|m)',r['distance'],re.I)
        assert m,r
        values.append(float(m.group(1))*(1000 if m.group(2).lower()=='km' else 1))
    assert values==sorted(values),values
    page.locator('#nearest-close').click()
    return rows

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for mobile in (False,True):
        views=[]
        for port,label in [(8035,'before'),(8036,'after')]:
            context=browser.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 985},is_mobile=mobile,has_touch=mobile,locale='ko-KR',geolocation={'latitude':35.1496,'longitude':126.8473},permissions=['geolocation'],reduced_motion='reduce')
            page=context.new_page()
            page.route('**/*',lambda route: route.continue_() if route.request.url.startswith('http://127.0.0.1:') else route.abort())
            page.goto(f'http://127.0.0.1:{port}/',wait_until='domcontentloaded')
            page.locator('#nearest-open-button').wait_for(timeout=20000)
            page.wait_for_timeout(600)
            geometry=coords(page)
            page.screenshot(path=str(out/f'{label}-home-{mobile}.png'))
            nearby=nearest(page)
            fold=page.locator('section[data-bbs-region="all"] details')
            assert not fold.get_attribute('open')
            fold.locator('summary').click()
            assert len(fold.locator('.home-bbs-item').all())==6
            ids=fold.locator('.home-bbs-item').evaluate_all("es=>es.map(e=>e.getAttribute('href'))")
            labeltext=fold.locator('.home-bbs-pagination a').inner_text()
            page.goto(f'http://127.0.0.1:{port}/page/karaoke1/',wait_until='domcontentloaded')
            page.locator('#nearest-open-button').wait_for(timeout=20000)
            regional=nearest(page)
            page.goto(f'http://127.0.0.1:{port}/map/karaoke1/',wait_until='domcontentloaded')
            assert page.locator('#map').count()==1
            views.append((geometry,nearby,regional,ids,labeltext))
            context.close()
        assert views[0][:3]==views[1][:3],f'Layout or location behavior changed (mobile={mobile})'
        assert views[0][3:]==views[1][3:],f'Homepage preview changed unexpectedly (mobile={mobile})'
        assert re.search(r'전체 기사 \d+개 보기',views[1][4]),views[1][4]
        print('PASS: desktop/mobile layout, location permission, distance sorting, region filter, TOP12, phone links, map, folded latest articles',mobile,flush=True)
    browser.close()
