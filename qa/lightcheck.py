import json,traceback,hashlib,subprocess,urllib.parse
from controls import sync_playwright,routes,Path
root=Path('dist').resolve()
cssfile='ab09-cyber-flow-20261223.css'
style=(root/'css'/cssfile).read_bytes()
key=hashlib.sha256(style).hexdigest()[:12]
pages=list(root.rglob("index.html"))
assert len(pages)>170
assert all(p.read_text().count('/css/'+cssfile+'?v='+key)==1 for p in pages)
print('PAGES',len(pages),key,flush=True)
previous=subprocess.check_output(['git','show','6e441b859dc088398e7423861134cf33c7fdfa7d:scripts/package-public.mjs']).decode().split('const flowCss=String.raw'+chr(96))[1].split(chr(96)+';\nconst flowJs')[0]
assert '@keyframes ab09-flow-orbit' in previous and 'const flowJs' not in previous
out=Path('art')
report={};errs=[]
def check(test,info):
 if not test:errs.append(str(info));print('FAIL',str(info)[:450],flush=True)
def dist(a):return float(a.split()[0])*(1000 if 'km' in a else 1)
def one(p,n,fresh=True):
 def read(r):
  a=urllib.parse.urlsplit(r.request.url)
  if a.hostname!='127.0.0.1':return r.abort()
  path=(root/urllib.parse.unquote(a.path).lstrip('/')).resolve()
  if path.is_dir():path=path/'index.html'
  if not path.is_relative_to(root) or not path.is_file():return r.fulfill(status=404,body='Missing')
  if not fresh and path.name==cssfile:return r.fulfill(body=previous,content_type="text/css")
  return r.fulfill(path=path)
 p.unroute('**/*');p.route('**/*',read)
 p.goto("http://127.0.0.1:8035"+routes.get(n,n),wait_until='domcontentloaded')
 p.evaluate("document.fonts.ready");p.wait_for_timeout(320)
def geom(p):
 return p.evaluate("""()=>{const z={width:document.documentElement.scrollWidth};
 const names='header.site-menu-host,.site-menu-trigger,.site-member-login,.top-ad-slot,.balba-hero,.balba-hero__copy,h1,.area-list a,.balba-button,.global-place-search,.global-place-search__button,.rotating-list-container,#nearest-open-button,.info-fold-card,.explore-index-card,.business-desc-card,.site-drawer__panel,.map-personal-toolbar,.chip,.btn,#zoom button,.leaflet-marker-icon,.detail-btn,.explorer-btn,.bbs-row,.bbs-article-card,.place-thumb-link';
 for(let key of names.split(','))z[key]=[...document.querySelectorAll(key)].map(e=>{let r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)});
 return z}""")
def effects(p):
 return p.evaluate("""()=>{const rows=[];
 for(const el of document.querySelectorAll('.ab09-flow-live,.balba-hero__shine,.ab09-ad-label,.global-place-search,.site-menu-trigger,header.site-menu-host')) {
 const rect=el.getBoundingClientRect();
 if(!rect.width||!rect.height ||rect.top>innerHeight||rect.bottom<0)continue;
 const c=getComputedStyle(el),a=getComputedStyle(el,'::after'),b=getComputedStyle(el,'::before');
 rows.push([el.id||el.className||el.localName,el.innerText?.slice(0,12),c.position,c.color,c.animationName,b.animationName,a.animationName,a.animationDelay,b.offsetDistance,a.pointerEvents,c.backgroundPosition,a.backgroundPosition])}return rows}""")
def shot(p,name):p.screenshot(path=out/(name+'.png'))
def run(p,m,n):
 tag=n+('_m' if m else '_pc')
 print('page',tag,flush=True)
 # The site intentionally reshuffles businesses on reload. Change just the
 # sheet in one document to compare identical text, photos and ordering.
 one(p,n)
 p.evaluate("""css=>{
   const sheet=document.querySelector('link[href*="ab09-cyber-flow"]')
   sheet.disabled=true
   const original=document.createElement('style')
   original.id='baseline-lighting';original.textContent=css;document.head.append(original)
 }""",previous)
 p.wait_for_timeout(220);before=geom(p)
 if n=='home':shot(p,'before_'+tag)
 p.evaluate("""()=>{
   document.querySelector('link[href*="ab09-cyber-flow"]').disabled=false
   document.getElementById('baseline-lighting').remove()
 }""")
 p.wait_for_timeout(340);after=geom(p)
 changes=[(k,str(before[k])[:95],str(after[k])[:95]) for k in before if before[k]!=after[k]]
 check(not changes,(tag,changes[:4]))
 report[tag]={'delta':changes,'width':after['width'],'rows':effects(p)}
 moving=report[tag]['rows']
 for r in moving:
  if r[6]=='jade-satin':check(r[2]!='static' and r[9]=='none',(tag,'off control',r[:8]))
 if n in ('home','region','map','story','login','detail','explore'):shot(p,tag)
 if n=='home':
  if m:
   label=p.locator('.area-list li[data-page="karaoke2"] a').first.evaluate("""e=>{const s=getComputedStyle(e,'::after');return [s.content,s.position,s.opacity,s.animationName]}""")
   check('광천동' in label[0] and label[1]=='static' and label[2]=='1' and label[3]=='none',('mobile district',label))
  check(len([r for r in moving if r[6]=='jade-satin'])>=12,('buttons',tag))
  check(len([r for r in moving if r[5]=='jade-orbit'])>=2,('orbit',tag))
  check(len(set(r[7] for r in moving if r[6]=='jade-satin'))>=10,('phase',tag))
  p.wait_for_timeout(625)
  after=effects(p)
  check([r[8] for r in moving]!=[r[8] for r in after],('no orbit',tag))
  shot(p,'later_'+tag)
  p.locator('.site-menu-trigger').first.click()
  p.locator('#site-drawer-menu.is-open').wait_for()
  p.keyboard.press('Escape')
  p.locator('#site-drawer-menu.is-open').wait_for(state='detached')
  p.wait_for_timeout(340)
  p.locator('.global-place-search__input').first.fill('상무지구')
  p.locator('.global-place-search__suggestion').first.wait_for()
  p.locator('.global-place-search__input').first.fill('')
  p.locator('.global-place-search').first.evaluate("e=>e.scrollIntoView({block:'center'})")
  p.wait_for_timeout(580);shot(p,'list_'+tag)
  p.locator('.info-fold-card summary').first.click()
  check(p.locator('.info-fold-card details').first.evaluate('e=>e.open'),('details',tag))
  p.locator('.info-fold-card summary').first.click()
  p.evaluate("window.scrollTo({top:0,behavior:'instant'})")
 if n in ('home','region'):
  if n=='home':
   top=p.locator('#top12-panel a.top12-item')
   check(top.count()==12 and top.evaluate_all('els=>els.every(e=>e.protocol==="tel:")'),('top12 links',tag,top.count()))
  p.locator('#nearest-open-button').click()
  p.wait_for_selector('.nearest-item .nearest-dist')
  p.wait_for_timeout(380)
  data=p.evaluate("""()=>[...document.querySelectorAll('.nearest-item')].map(e=>[e.querySelector('.nearest-dist').innerText,e.getAttribute('href'),e.querySelector('.nearest-meta').innerText])""")
  distances=[dist(row[0]) for row in data]
  check(0<len(data)<=12 and distances==sorted(distances) and all(r[1].startswith('tel:') for r in data),('nearest',tag))
  if n=='region':check(len(set(r[2] for r in data))==1,('regional scope',tag))
  else:check(len(data)==12,('top12',tag))
  print('nearest',tag,len(data),len(set(r[2] for r in data)),flush=True)
  if m:shot(p,'near_'+tag)
  p.locator('#nearest-close').click()
 if n=='map':
  check(p.locator('.leaflet-marker-pane .ab09-flow-control').count()==0,('map pin',tag))
  check(p.locator('.leaflet-marker-icon').count()>0,('map presence',tag))
  p.locator('#plus').click()
 if n=='login':
  p.locator('.auth-tab').last.click()
  p.locator('#signupEmail').wait_for(state="visible")
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
 for m in (True,False):
  for n in ('home','region','map','story','detail','explore','login','bbs','alba','room'):
   p=b.new_page(viewport={'width':390 if m else 1440,'height':844 if m else 985},is_mobile=m,has_touch=m,locale='ko-KR',geolocation={'latitude':35.1496,'longitude':126.8473},permissions=['geolocation'])
   p.set_default_timeout(5500)
   try:run(p,m,n)
   except Exception as e:
    errs.append(str(e)[:220]);print(traceback.format_exc()[-850:],flush=True)
    try:shot(p,'issue_'+n+str(m))
    except Exception:pass
   finally:p.close()
  p=b.new_page(viewport={'width':375 if m else 1366,'height':820},reduced_motion="reduce",is_mobile=m)
  one(p,'home')
  check(not p.evaluate("document.getAnimations().filter(a=>/^(jade-|ab09-)/.test(a.animationName)).length"),('reduce',m))
  p.close()
 for q in [320,350,414]:
  p=b.new_page(viewport={'width':q,'height':844},is_mobile=True,has_touch=True)
  one(p,'home')
  check(p.evaluate("""()=>{const a=document.querySelector('.area-list li[data-page="karaoke2"] a'),s=getComputedStyle(a,'::after');return s.content.includes('광천동')&&s.opacity==='1'&&s.position==='static'&&s.animationName==='none'&&[...document.querySelectorAll('.area-list a')].every(e=>e.getBoundingClientRect().right<=innerWidth+1)}"""),('mobile labels',q))
  shot(p,'narrow_'+str(q))
  p.close()
 b.close()
(out/'results.json').write_text(json.dumps(report,ensure_ascii=False))
print('failures',len(errs),flush=True)
assert not errs,errs[:3]
