"""Known, trusted fixture only. Not a substitute for running the production runner on Chrome and Firefox."""
import importlib.util, pathlib, tempfile, os, json
from playwright.sync_api import sync_playwright
module_path=pathlib.Path(__file__).resolve().parents[1]/'apps/runner/execute.py'
spec=importlib.util.spec_from_file_location('runner',module_path); runner=importlib.util.module_from_spec(spec);spec.loader.exec_module(runner)
html='''<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body><input id="file" type="file"><span id="count">0</span><input id="name"><button id="save">Speichern</button><button id="export">Export</button><span id="saved"></span><script>globalThis.calc=(a,b)=>a*b;document.querySelector('#file').onchange=async e=>{const rows=JSON.parse(await e.target.files[0].text());document.querySelector('#count').textContent=rows.length};document.querySelector('#save').onclick=()=>document.querySelector('#saved').textContent=document.querySelector('#name').value;document.querySelector('#export').onclick=()=>{const a=document.createElement('a');a.download='result.json';a.href=URL.createObjectURL(new Blob(['[1,2]']));a.click()};</script></body></html>'''
cases=[{'id':'upload','steps':[{'action':'upload','selector':'#file','dataset':'demo'},{'action':'text','selector':'#count','expected':'2'}]},{'id':'interaction','steps':[{'action':'fill','selector':'#name','value':'Müller'},{'action':'click','selector':'#save'},{'action':'text','selector':'#saved','expected':'Müller'}]},{'id':'export','steps':[{'action':'download','selector':'#export','expected':'[1,2]'}]},{'id':'function','steps':[{'action':'call','selector':'calc','args':[6,7],'expected':'42'}]},{'id':'mobile','viewport':'mobile','steps':[{'action':'overflow'},{'action':'visible','selector':'#file'}]},{'id':'negative-control','steps':[{'action':'text','selector':'#count','expected':'wrong'}]}]
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'))
    try:
        print('Chromium version:',browser.version)
        results=[]
        for case in cases:
            context=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844} if case.get('viewport')=='mobile' else {'width':1440,'height':900},offline=True)
            page=context.new_page();page.set_default_timeout(3000)
            try:
                page.set_content(html);interpreter=runner.TestInterpreter(page,{'demo':'[{"id":1},{"id":2}]'})
                for step in case['steps']:interpreter.execute(step)
                results.append(True);print(case['id'],'passed')
            except Exception as e:
                results.append(False);print(case['id'],'failed',str(e)[:120])
            finally:context.close()
        assert all(results[:-1]) and not results[-1]
        print('6/6 assertions met (including expected failure); real Chromium using set_content, navigation blocked by policy. Production runner not validated.')
    finally:browser.close()
