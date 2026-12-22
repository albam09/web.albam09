from playwright.sync_api import sync_playwright
from pathlib import Path
import json
routes={'home':'/','region':'/page/karaoke1/','bbs':'/bbs/','story':'/bbs/360/','detail':'/'+str(next(Path('dist/place').glob('*/index.html')).parent.relative_to("dist"))+'/','map':'/map/karaoke1/','room':'/page/room/','explore':'/explore/','alba':'/bubble-alba/','login':'/login/'}
def newpage(b,m=False,port=8035,reduce=False):
 p=b.new_page(viewport={'width':390 if m else 1440,'height':844 if m else 985},is_mobile=m,has_touch=m,locale='ko-KR',geolocation={'latitude':35.1496,'longitude':126.8473},permissions=['geolocation'],reduced_motion='reduce' if reduce else 'no-preference')
 p.route('**/*', lambda r:r.continue_() if r.request.url.startswith('http://127.0.0.1:') else r.abort())
 p.set_default_timeout(5500)
 return p
def goto(p,name,port=8035):
 p.goto('http://127.0.0.1:'+str(port)+routes.get(name,name),wait_until="domcontentloaded")
 p.wait_for_timeout(480)
scan="""() => {
const result={};for(let e of document.querySelectorAll('a,button,summary,input[type=submit],[role=button],header,section,form,h1,h2,article,[class*=card],.balba-hero__shine')) {
 let r=e.getBoundingClientRect(); if(r.height===0||r.width===0)continue;
 let c=getComputedStyle(e);const n=e.localName+(e.id?'#'+e.id:'')+(e.classList.length?'.'+[...e.classList].join('.'):'');
 const ps=p=>{let s=getComputedStyle(e,'::'+p);return s.content=='none'?'_':(s.content.slice(0,6)||'Y')};
 let k=n+' '+(e.parentNode?.className||e.parentNode?.localName||'').toString().slice(0,38);
 if(!result[k]) result[k]=[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),c.position,c.overflow,c.borderRadius,ps('before'),ps('after'),c.animationName,e.innerText?.trim().replaceAll('\\n',' ').slice(0,18)].join('|')
}return result;}"""
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
  for m in (False,True):
   p=newpage(b,m)
   for n in routes if not m else ['home','region','map','bbs']:
    print(n,m,flush=True);goto(p,n)
    name='art/orig_'+n+('_m' if m else '')
    p.screenshot(path=name+'.png')
    Path(name+'.txt').write_text('\n'.join(k+'  '+v for k,v in p.evaluate(scan).items()))
    if n=='home':
     p.evaluate("window.scrollTo(0,842)");p.wait_for_timeout(400);p.screenshot(path=name+'2.png')
   p.close()
  b.close()
