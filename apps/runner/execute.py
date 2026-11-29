"""Trusted test interpreter. It executes only declarative test steps, never AI test scripts."""
import base64, csv, hashlib, io, json, os, pathlib, sys, tempfile
from playwright.sync_api import sync_playwright, expect

class BindingError(Exception):
    pass

class TestInterpreter:
    def __init__(self, page, datasets):
        self.page, self.datasets = page, datasets
    def execute(self, step):
        action = step['action']
        if action == 'healthy':
            expect(self.page.locator('body')).to_be_attached(); return
        if action == 'reload':
            self.page.reload(wait_until='domcontentloaded'); return
        if action == 'overflow':
            if self.page.evaluate('document.documentElement.scrollWidth > innerWidth + 1'): raise AssertionError('Horizontaler Seitenüberlauf')
            return
        if action == 'call':
            if not self.page.evaluate('name => {try{return typeof name.split(".").reduce((o,k)=>o[k],globalThis)==="function";}catch{return false;}}',step['selector']): raise BindingError('Funktionsreferenz nicht vorhanden')
            actual=self.page.evaluate('''async ({name,args}) => {const parts=name.split('.'); let owner=globalThis; for(const part of parts.slice(0,-1)) owner=owner[part]; return await owner[parts.at(-1)](...args);}''', {'name':step['selector'],'args':step['args']})
            if actual!=json.loads(step['expected']): raise AssertionError('Funktionsresultat weicht vom Sollwert ab')
            return
        loc = self.resolve(step)
        try:
            loc.first.wait_for(state='attached', timeout=4000)
            if loc.count()!=1: raise BindingError('Bedienelement nicht eindeutig')
        except Exception as e:
            raise BindingError('Bedienelement nicht eindeutig oder im aktuellen Zustand nicht erreichbar: '+str(e)[:300]) from e
        handlers = {'click':lambda:loc.click(), 'fill':lambda:loc.fill(step['value']),
            'select':lambda:loc.select_option(step['value']), 'visible':lambda:expect(loc).to_be_visible(),
            'text':lambda:expect(loc).to_have_text(step['expected']), 'value':lambda:expect(loc).to_have_value(step['expected']),
            'upload':lambda:self.upload(loc,step), 'download':lambda:self.download(loc,step)}
        handlers[action]()
    def resolve(self, step):
        ref=step.get('locator')
        if not ref: return self.page.locator(step['selector'])
        if ref['kind']=='role': return self.page.get_by_role(ref['role'], name=ref['name'], exact=True)
        if ref['kind']=='label': return self.page.get_by_label(ref['name'], exact=True)
        if ref['kind']=='testid': return self.page.get_by_test_id(ref['name'])
        raise BindingError('Unbekannter Locator')
    def upload(self, loc, step):
        content=self.datasets[step['dataset']]; name=step.get('value') or step['dataset']+'.json'
        name=pathlib.Path(name).name
        if name.endswith('.csv'):
            rows=json.loads(content); out=io.StringIO(); keys=list(dict.fromkeys(k for row in rows for k in row)); writer=csv.DictWriter(out,fieldnames=keys);writer.writeheader();writer.writerows(rows);content=out.getvalue()
        elif name.endswith('.xlsx'):
            from openpyxl import Workbook
            rows=json.loads(content); wb=Workbook(); ws=wb.active; keys=list(dict.fromkeys(k for row in rows for k in row));ws.append(keys)
            for row in rows: ws.append([row.get(k) for k in keys])
            output=io.BytesIO();wb.save(output);content=output.getvalue()
        elif not name.endswith('.json'): raise ValueError('Nur JSON/CSV/XLSX als Upload unterstützt')
        loc.set_input_files({'name':name,'mimeType':'text/csv' if name.endswith('.csv') else ('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' if name.endswith('.xlsx') else 'application/json'),'buffer':content if isinstance(content,bytes) else content.encode()})
    def download(self, loc, step):
        with self.page.expect_download() as d: loc.click()
        downloaded=d.value;path=downloaded.path()
        if os.stat(path).st_size>1_000_000: raise ValueError('Export zu groß')
        if downloaded.suggested_filename.endswith('.xlsx'):
            from openpyxl import load_workbook
            with open(path,'rb') as f:
                wb=load_workbook(f,read_only=True,data_only=True); rows=list(wb.active.values); wb.close()
            actual=[dict(zip(rows[0],row)) for row in rows[1:]] if rows else []
            if actual!=json.loads(step['expected']): raise AssertionError('XLSX-Inhalt weicht vom Sollwert ab')
        elif pathlib.Path(path).read_text(encoding='utf-8')!=step['expected']: raise AssertionError('Exportinhalt weicht vom Sollwert ab')

class BrowserSuite:
    def __init__(self, job): self.job=job
    def run(self):
        html=self.job['html']; plan=self.job['plan']; datasets=self.job['datasets']
        results=[]; versions={}
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
            path=pathlib.Path(tmp)/'app.html';path.write_text(html,encoding='utf-8');url=path.as_uri()
            for name,engine,opts in [('chrome',p.chromium,{'channel':'chrome','chromium_sandbox':True}),('firefox',p.firefox,{})]:
                try:
                    browser=engine.launch(headless=True,**opts);versions[name]=browser.version
                except Exception as e:
                    for case in plan['cases']: results.append({'id':case['id'],'browser':name,'status':'failed','error':'Browserstart fehlgeschlagen','failureKind':'environment'})
                    continue
                try:
                    for case in plan['cases']: results.append(self.case(browser,name,case,url,datasets))
                finally: browser.close()
        return {'results':results,'browsers':versions,'artifactHash':hashlib.sha256(html.encode()).hexdigest()}
    def case(self,browser,name,case,url,datasets):
        result={'id':case['id'],'browser':name,'status':'passed'};context=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844} if case.get('viewport')=='mobile' else {'width':1440,'height':900},offline=True)
        page=context.new_page();page.set_default_timeout(4000);page.set_default_navigation_timeout(8000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));remote=[];page.on('request',lambda r:remote.append(r.url) if r.url.startswith(('https:','http:','ws:','wss:')) else None)
        try:
            page.goto(url,wait_until='domcontentloaded'); interpreter=TestInterpreter(page,datasets)
            for step in case['steps']: interpreter.execute(step)
            if errors: raise AssertionError('JavaScript: '+errors[0])
            if remote: raise AssertionError('Unerwartete externe Netzwerkabhängigkeit')
        except Exception as e:
            result.update(status='failed',error=str(e)[:1000],failureKind='binding' if isinstance(e,BindingError) else 'assertion')
            try:
                image=page.screenshot(type='jpeg',quality=45,timeout=3000)
                if len(image)<150000: result['screenshot']=base64.b64encode(image).decode()
            except Exception: pass
        finally: context.close()
        return result
if __name__=='__main__':
    with open(sys.argv[1],encoding='utf-8') as f: job=json.load(f)
    if job.get('kind')=='import-xlsx':
        from spreadsheet_import import parse_workbook
        print(json.dumps(parse_workbook(job['base64']),ensure_ascii=False,allow_nan=False))
    else:
        print(json.dumps(BrowserSuite(job).run(),ensure_ascii=False))
