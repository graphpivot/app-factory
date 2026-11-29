"""Trusted local Chromium fixture; not a production runner test."""
import importlib.util, pathlib, os
from playwright.sync_api import sync_playwright
path=pathlib.Path(__file__).resolve().parents[1]/'apps/runner/execute.py'
spec=importlib.util.spec_from_file_location('runner',path);runner=importlib.util.module_from_spec(spec);spec.loader.exec_module(runner)
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'))
    try:
        page=browser.new_page();page.set_default_timeout(1000)
        page.set_content('<label>Name<input></label><button onclick="document.querySelector(\'output\').textContent=document.querySelector(\'input\').value">Speichern</button><output data-testid="saved"></output><button>Mehr</button><button>Mehr</button>')
        test=runner.TestInterpreter(page,{})
        test.execute({'action':'fill','locator':{'kind':'label','name':'Name'},'value':'K-003'})
        test.execute({'action':'click','locator':{'kind':'role','role':'button','name':'Speichern'}})
        test.execute({'action':'text','locator':{'kind':'testid','name':'saved'},'expected':'K-003'})
        print('3/3 semantic locator actions passed')
        for name in ['Mehr','Nicht vorhanden']:
            try:test.execute({'action':'click','locator':{'kind':'role','role':'button','name':name}})
            except runner.BindingError:print('Expected binding failure:',name)
            else:raise AssertionError('Missing binding error')
        print('5/5 expectations met; Chromium set_content only.')
    finally:browser.close()
