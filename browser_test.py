"""Run against the checked-out app, or a live URL passed as argument."""
import sys
from pathlib import Path
from io import BytesIO
from datetime import date
from playwright.sync_api import sync_playwright
from openpyxl import Workbook

book=Workbook()
sheet=book.active
sheet.append(['agent','opened','minutes'])
sheet.append(['Điền',date(2026,12,13),10])
sheet.append(['Linh',None,0])
book.create_sheet('other').append(['unrelated'])
data=BytesIO()
book.save(data)
url=sys.argv[1] if len(sys.argv)>1 else Path('datacheck/index.html').resolve().as_uri()
with sync_playwright() as api:
    browser=api.chromium.launch()
    for width in [360,1280]:
        page=browser.new_page(viewport={'width':width,'height':850})
        page.set_default_timeout(6500)
        errors=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        page.goto(url)
        page.click('#lang')
        page.wait_for_selector('#feature')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.click('[data-tab="3"]')
        page.select_option('#ruleKind','unique')
        page.click('#addRule button')
        page.select_option('#ruleCol','minutes')
        page.select_option('#ruleKind','max')
        page.fill('#bound','120')
        page.click('#addRule button')
        assert page.locator('#content tbody tr').count()==3
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        with page.expect_download() as saved:
            page.click('#saveRules')
        page.click('[data-rm="0"]')
        page.set_input_files('#loadRules',str(saved.value.path()))
        page.wait_for_selector('[data-rm="1"]')
        with page.expect_download() as issues:
            page.click('#violations')
        assert '185' in issues.value.path().read_text()
        page.click('[data-tab="0"]')
        page.select_option('#feature','1')
        page.click('[data-tab="2"]')
        page.select_option('#mode','median')
        page.click('#apply')
        assert '14 dòng' in page.inner_text('.drop')
        page.select_option('#filter','outlier')
        assert '185' in page.inner_text('#rows')
        page.click('[data-tab="2"]')
        page.click('#restore')
        assert '16 dòng' in page.inner_text('.drop')

        def upload(name,content):
            page.set_input_files('#upload',{'name':name,'mimeType':'application/octet-stream','buffer':content})
            page.locator('.drop').get_by_text(name,exact=True).wait_for()

        upload('test.xlsx',data.getvalue())
        page.click('[data-tab="1"]')
        assert '2026-12-13' in page.inner_text('#rows')
        upload('file.json',b'[{"id":1,"name":"<img>"}]')
        page.click('[data-tab="1"]')
        assert page.locator('img').count()==0
        assert '<img>' in page.inner_text('#rows')
        upload('tickets.csv',b'id,minutes\nA,1\nA,1\nB,2')
        for ext in ['csv','json']:
            with page.expect_download() as info:
                page.click('#'+ext)
            assert 'minutes' in info.value.path().read_text()
        assert page.pdf().startswith(b'%PDF')
        assert not errors,errors
        print(width,'passed')
        page.close()
    browser.close()
