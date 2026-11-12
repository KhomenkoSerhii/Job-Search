"""Collect public DOU directory records. No vacancy applications or account access.
Run: python3 research/ua-companies/collect.py
"""
import csv, html, http.cookiejar, json, re, time, urllib.request, sys
from urllib.parse import urlencode
from pathlib import Path
ROOT = Path(__file__).resolve().parent
BASE = 'https://jobs.dou.ua/companies/'
jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
opener.addheaders = [('User-Agent', 'Mozilla/5.0 (compatible; CompanyDirectoryResearch/1.0)')]
def fetch(url, data=None):
    for attempt in range(3):
        try:
            with opener.open(url, data, timeout=30) as response:
                return response.read().decode('utf-8')
        except Exception:
            if attempt == 2: raise
            time.sleep(2 + attempt * 3)
def clean(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', s))).strip()
def parse(s):
    rows=[]
    for block in re.split(r'<div class="company">',s)[1:]:
        m=re.search(r'<a class="cn-a" href="([^"]+)">(.*?)</a>', block, re.S)
        if not m: continue
        city=re.search(r'<span class="city[^\"]*">(.*?)</span>',block,re.S)
        count=re.search(r'<span>Вакансії</span>\s*(\d+)',block)
        rows.append(dict(name=clean(m[2]),dou_url=html.unescape(m[1]),locations=clean(city[1]) if city else '',directory_vacancy_count=int(count[1]) if count else 0,source=BASE))
    return rows
query = urlencode({'size': sys.argv[1]}) if len(sys.argv)>1 else ''
source_url=BASE+('?' + query if query else '')
existing=json.loads((ROOT/'dou-directory.json').read_text()) if query and (ROOT/'dou-directory.json').exists() else []
def snapshot(rows):
    merged={r['dou_url']:r for r in existing}
    merged.update({r['dou_url']:r for r in rows})
    (ROOT/'dou-directory.json').write_text(json.dumps(list(merged.values()),ensure_ascii=False,indent=2))
s=fetch(source_url)
token=re.search(r'window.CSRF_TOKEN = "([^"]+)"',s)[1]
rows=parse(s)
from urllib.parse import urlencode
page=0
complete=False
try:
    while page < 2000:
        payload=urlencode(dict(csrfmiddlewaretoken=token,count=len(rows))).encode()
        req=urllib.request.Request(BASE+'xhr-load/?'+query,data=payload,headers={'Referer':source_url,'X-Requested-With':'XMLHttpRequest'})
        raw=fetch(req)
        d=json.loads(raw)
        batch=parse(d.get('html',''))
        if d.get('error'): raise RuntimeError(str(d))
        if len(batch) != d.get('num'): raise RuntimeError('Parsed count differs from server count')
        if not batch and not d.get('last'): raise RuntimeError('Empty page without end marker')
        if set(r['dou_url'] for r in batch).issubset(set(r['dou_url'] for r in rows)) and batch: raise RuntimeError('Repeated page')
        rows.extend(batch);page+=1
        if page%20==0: print(f'pages={page}, companies={len(rows)}',flush=True)
        if page%20==0: snapshot(rows)
        if d.get('last'): complete=True;break
        time.sleep(.25)
finally:
    snapshot(rows)
    status_path=ROOT/'collection-status.json'
    statuses=json.loads(status_path.read_text()) if status_path.exists() else {}
    if 'queries' not in statuses: statuses={'queries':{'unfiltered':statuses}}
    statuses['queries'][query or 'unfiltered']=dict(end_marker_received=complete,pages=page,records=len(rows),last_names=[r['name'] for r in rows[-3:]],checked_at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()))
    status_path.write_text(json.dumps(statuses,ensure_ascii=False,indent=2))
    print(f'Finished: {len(rows)} records, complete={complete}',flush=True)
