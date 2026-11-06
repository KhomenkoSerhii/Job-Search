"""Build a broad employer discovery catalog, preserving sources and uncertainty.
Commands: python3 research/ua-companies/catalog.py extras|enrich|build
Uses standard library only. Enrichment reads public profiles; never applies.
"""
import concurrent.futures, csv, html, json, re, sys, time, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
ROOT=Path(__file__).resolve().parent
STAMP=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
def clean(s): return re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>',' ',s))).strip()
def get(url):
    req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; CompanyDirectoryResearch/1.0)'})
    with urllib.request.urlopen(req,timeout=15) as r: return r.read().decode('utf-8',errors='replace')
def save(name,rows): (ROOT/name).write_text(json.dumps(rows,ensure_ascii=False,indent=2))
def read(name,default=None):
    p=ROOT/name
    return json.loads(p.read_text()) if p.exists() else default

def extras():
    sitemap=ET.fromstring(get('https://jobs.dou.ua/sitemap-companies.xml'))
    save('dou-sitemap-urls.json',[node.text for node in sitemap.iter() if node.tag.endswith('loc')])
    rows=[]
    url='https://itcluster.lviv.ua/members/'
    s=get(url)
    for u,body in re.findall(r'<a\b[^>]*href="([^"]+)"[^>]*class="item_member[^\"]*"[^>]*>(.*?)</a>',s,re.S):
        m=re.search(r'alt="([^"]+)"',body)
        if m: rows.append(dict(name=clean(m[1]),website=html.unescape(u).strip(),source=url,relation='Lviv IT Cluster member'))
    url='https://it-kharkiv.com/members/'
    s=get(url).split('id="tab-02"',1)[1].split('id="tab-03"',1)[0]
    for u,name in re.findall(r'<a href="([^"]+)" class="image"[^>]*><img[^>]*alt="([^"]+)"',s):
        rows.append(dict(name=clean(name),website=html.unescape(u).strip(),source=url,relation='Kharkiv IT Cluster member'))
    for page in range(1,4):
        url=f'https://itukraine.org.ua/wp-json/wp/v2/members?per_page=100&page={page}&lang=en'
        batch=json.loads(get(url))
        if not isinstance(batch,list): raise RuntimeError(str(batch))
        for r in batch:
            rows.append(dict(name=clean(r['title']['rendered']),website='',source=r['link'],relation='IT Ukraine member'))
    rows.append(dict(name='Flamingo',website='https://www.flamingo.run/',career_url='https://www.flamingo.run/about',source='https://www.flamingo.run/about',relation='User supplied; Ukraine hiring eligibility needs verification'))
    save('association-records.json',rows)
    print('Association + user records:',len(rows),flush=True)

def enrich():
    rows=read('dou-directory.json',[])
    # Enrich all currently listed employers with vacancies before dormant profiles.
    rows=sorted(rows,key=lambda x:-x['directory_vacancy_count'])[:1500]
    extra=read('association-records.json',[])
    targets=[r['dou_url'] for r in rows]+[r['source'] for r in extra if not r['website']]
    results=read('profile-websites.json',{})
    targets=[u for u in dict.fromkeys(targets) if u not in results]
    def work(url):
        try:
            s=get(url)
            if 'jobs.dou.ua' in url:
                m=re.search(r'<div class="site">\s*<a href="([^"]+)"',s)
                website=html.unescape(m[1]).strip() if m else ''
            else:
                # ITU prints the corporate website as visible link text near contacts.
                candidates=re.findall(r'<a\b[^>]*href="(https?://[^"]+)"[^>]*>([^<]+)</a>',s)
                website=next((html.unescape(u).strip() for u,label in candidates if urlsplit(u).netloc.removeprefix('www.').lower() in clean(label).lower() and not any(h in urlsplit(u).netloc for h in ['itukraine.org.ua','linkedin.com','facebook.com','instagram.com','youtube.com'])), '')
            time.sleep(.2)
            return url,dict(website=website,status='listed_on_source' if website else 'not_found',checked_at=STAMP)
        except Exception as e: return url,dict(website='',status='fetch_error',error=str(e),checked_at=STAMP)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for i,(url,value) in enumerate(pool.map(work,targets),1):
            results[url]=value
            if i%100==0: save('profile-websites.json',results);print(f'Profiles enriched: {i}/{len(targets)}',flush=True)
    save('profile-websites.json',results)
    print('Profile enrichment finished',len(results),flush=True)

def resolve():
    """Resolve sitemap-only profiles, which can be absent from size filters."""
    rows=read('dou-directory.json',[])
    known={r['dou_url'] for r in rows}
    results=read('sitemap-profiles.json',{})
    urls=[u for u in read('dou-sitemap-urls.json',[]) if u not in known and u not in results]
    def work(url):
        try:
            page=get(url)
            heading=re.search(r'<h1 class="g-h2">(.*?)</h1>',page,re.S)
            if not heading: raise ValueError('Company heading not found')
            site=re.search(r'<div class="site">\s*<a href="([^"]+)"',page)
            offices=re.search(r'<div class="offices[^"]*">(.*?)</div>',page,re.S)
            time.sleep(.2)
            return url,dict(name=clean(heading[1]),website=html.unescape(site[1]).strip() if site else '',locations=clean(offices[1]) if offices else '',status='profile_read',checked_at=STAMP)
        except Exception as e:return url,dict(status='fetch_error',error=str(e),checked_at=STAMP)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for i,(url,value) in enumerate(pool.map(work,urls),1):
            results[url]=value
            if i%100==0:save('sitemap-profiles.json',results);print(f'Sitemap profiles: {i}/{len(urls)}',flush=True)
    save('sitemap-profiles.json',results)
    print('Sitemap resolution finished',len(results),flush=True)

def namekey(s): return re.sub(r'[^\w]','',s.casefold())
def domain(u):
    try: return urlsplit(u).netloc.lower().removeprefix('www.')
    except ValueError: return ''
def build():
    profiles=read('profile-websites.json',{})
    rows=[]
    for r in read('dou-directory.json',[]):
        p=profiles.get(r['dou_url'],{})
        rows.append(dict(name=r['name'],website=p.get('website',''),dou_url=r['dou_url'],locations=r['locations'],directory_vacancy_count=r['directory_vacancy_count'],source=r['dou_url'],relation='DOU directory; ownership and Ukraine eligibility unverified'))
    known={r['dou_url'] for r in rows}
    for url,r in read('sitemap-profiles.json',{}).items():
        if url not in known and r.get('name'):
            rows.append(dict(name=r['name'],website=r['website'],dou_url=url,locations=r['locations'],directory_vacancy_count=None,source=url,relation='DOU sitemap profile; ownership and Ukraine eligibility unverified'))
    rows+=read('association-records.json',[])
    combined=[]; names={};domains={};collisions=[]
    for r in rows:
        r=dict(r)
        if not r.get('website'): r['website']=profiles.get(r['source'],{}).get('website','')
        key=namekey(r['name']);host=domain(r['website'])
        # Only exact normalized names auto-merge. Shared domains can be groups/brands.
        if key in names and r.get('dou_url') and combined[names[key]].get('dou_url') and r['dou_url'] != combined[names[key]]['dou_url']:
            key += '|' + r['dou_url']
        if key in names:
            old=combined[names[key]]
            for k in ['website','dou_url','locations','career_url']:
                if r.get(k) and not old.get(k):old[k]=r[k]
                elif r.get(k) and old.get(k) and r[k]!=old[k] and k=='website':
                    old['alternate_websites']=sorted(set(old['alternate_websites']+[r[k]]))
            old['sources']=sorted(set(old['sources']+[r['source']]))
            old['relations']=sorted(set(old['relations']+[r['relation']]))
            continue
        names[key]=len(combined)
        combined.append(dict(name=r['name'],website=r.get('website',''),career_url=r.get('career_url',''),dou_url=r.get('dou_url',''),locations=r.get('locations',''),directory_vacancy_count=r.get('directory_vacancy_count',0),sources=[r['source']],relations=[r['relation']],alternate_websites=[],checked_at=STAMP))
    for r in combined:
        u=r['website']
        if not r['career_url'] and re.search(r'(?:career|vacanc|/jobs|jobs\.)',u,re.I):r['career_url']=u
        if r['dou_url']=='https://jobs.dou.ua/companies/intellias/':r['career_url']='https://career.intellias.com/vacancies/'
        r['website_status']='listed_on_source_not_live_verified' if u else 'needs_discovery'
        if domain(u) in ['linkedin.com','facebook.com','instagram.com','t.me','linktr.ee','youtube.com','djinni.co','jobs.dou.ua']:
            r['website_status']='social_or_directory_link_only'
        r['career_status']='candidate_not_job_feed_verified' if r['career_url'] else 'needs_discovery'
        r['react_hiring_status']='not_checked'
        host=domain(u)
        if host and host not in ['linkedin.com','facebook.com','jobs.dou.ua','djinni.co']:
            domains.setdefault(host,[]).append(r['name'])
    collisions=[dict(domain=h,names=ns) for h,ns in domains.items() if len(ns)>1]
    combined.sort(key=lambda r:r['name'].casefold())
    save('companies.json',combined);save('possible-duplicates.json',collisions)
    known={r['dou_url'] for r in combined if r['dou_url']}
    sitemap=set(read('dou-sitemap-urls.json',[]))
    save('unresolved-profile-urls.json',sorted(sitemap-known))
    save('all-discovered-profile-urls.json',sorted(sitemap|known))
    keys=list(combined[0])
    for file,subset in [('companies.csv',combined),('companies-with-websites.csv',[r for r in combined if r['website_status']=='listed_on_source_not_live_verified'])]:
        with (ROOT/file).open('w',encoding='utf-8-sig',newline='') as f:
            writer=csv.DictWriter(f,fieldnames=keys);writer.writeheader()
            for r in subset:
                flat={k:' | '.join(v) if isinstance(v,list) else v for k,v in r.items()}
                # Avoid spreadsheet formula execution from external names/fields.
                flat={k:"'"+v if isinstance(v,str) and v.startswith(('=','+','-','@')) else v for k,v in flat.items()}
                writer.writerow(flat)
    stats=dict(records=len(combined),with_websites=sum(r['website_status']=='listed_on_source_not_live_verified' for r in combined),with_career_candidates=sum(bool(r['career_url']) for r in combined),dou_records=len(read('dou-directory.json',[])),association_records=len(read('association-records.json',[])),possible_shared_domains=len(collisions),discovered_dou_profiles=len(sitemap|known),unresolved_sitemap_profiles=len(sitemap-known),checked_at=STAMP,dou_collection=read('collection-status.json',{}))
    save('summary.json',stats);print(json.dumps(stats,ensure_ascii=False,indent=2))
if __name__=='__main__':globals()[sys.argv[1]]()
