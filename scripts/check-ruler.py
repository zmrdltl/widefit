"""npm run build && npm run og:fit 후 공유 주소와 눈금·PNG·미지원 측정 동작 점검."""
import argparse
import concurrent.futures
import json
import os
import re
import struct
import unicodedata
import urllib.request
from urllib.parse import urlsplit,quote
from pathlib import Path
from playwright.sync_api import sync_playwright
from screenshots import serve_dist

ROOT = Path(__file__).resolve().parent.parent
WEEK = json.loads((ROOT / 'src/data/snapshot.json').read_text())['meta']['edition']
PUBLIC = 'https://zmrdltl.github.io/widefit/'

def check_pages(base):
    def fetch(path):
        with urllib.request.urlopen(base + path, timeout=18) as response:
            assert response.status == 200
            return response.read()
    def check(item):
        code,mm,suffix = item
        key=f'{code}-{mm}{suffix}'
        path='fit/'+key+'/'
        html=fetch(path).decode()
        assert f'name="fit-filter" content="{key}"' in html
        assert f'<title>한치수 · 남성 {code} {mm}mm · {"제조사만" if suffix else "제조사·판매처"}</title>' in html
        assert WEEK in re.search('<meta property="og:description" content="([^"]*)"',html)[1]
        assert f'property="og:url" content="{PUBLIC}{path}"' in html
        assert html.count(f'content="{PUBLIC}{path}share.png"') == 2
        png=fetch(path+'share.png')
        assert png[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',png[16:24])==(1200,630)
    conditions=[(c,n,s) for c in ('2E','4E') for n in range(210,351,5) for s in ('','-official')]
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(check,conditions))
    print('공유 주소와 그림',len(conditions))

def check_detail_copy(browser,base,engine):
    snap=json.loads((ROOT/'src/data/snapshot.json').read_text())
    slug=next((m['entitySlug'] for m in snap['models'] if m['entitySlug']=='아식스-노바블라스트5'),snap['models'][0]['entitySlug'])
    model='model/'+quote(slug,safe='')+'/'
    question='question/'+quote(snap['questions'][0]['slug'],safe='')+'/'
    raw='len=268&width=107&gender=m'
    fit='?fit=4E-265-official'
    # 창 위치와 query 전체가 클립보드나 복사 실패 안내로 들어가지 않아야 한다.
    cases=[
        ('?'+raw+'&model='+quote(slug),model),
        (model+fit+'&'+raw+'#private',model+fit),
        (question+fit+'&'+raw,question+fit),
        (question+'?fit=2E-272&'+raw,question),
        (model+'?fit=2E-270&fit=4E-265&'+raw,model),
    ]
    for blocked in (False,True):
        permissions=['clipboard-read','clipboard-write'] if engine=='chromium' and not blocked else []
        page=browser.new_page(viewport={'width':320,'height':844},reduced_motion='reduce',locale='ko-KR',permissions=permissions)
        page.set_default_timeout(10000)
        if blocked:
            page.add_init_script('''Object.defineProperty(navigator,'clipboard',{value:undefined});
                document.execCommand=()=>false;''')
        elif engine!='chromium':
            page.add_init_script('''Object.defineProperty(navigator,'clipboard',{value:{
                writeText:async s=>{window.copied=s},readText:async()=>window.copied
            }});''')
        for route,path in cases:
            page.goto(base+route,wait_until='domcontentloaded')
            button=page.locator('[data-act="route-share"]')
            button.click()
            status=page.locator('.route-status')
            expected=PUBLIC+path
            if blocked:
                status.filter(has_text='복사가 막혔어요').wait_for()
                assert status.inner_text().splitlines()[-1]==expected
                assert '주소창' not in status.inner_text()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            else:
                status.filter(has_text='클립보드에 복사했어요').wait_for()
                assert page.evaluate('navigator.clipboard.readText()')==expected
        page.close()
    print('일반 상세 복사·실패 안내 각각',len(cases),'건 통과', '실제 클립보드' if engine=='chromium' else '대체 클립보드')

def verify(browser,base):
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce',locale='ko-KR')
    page.set_default_timeout(6500)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    loc=page.locator
    def visit(route):
        page.goto(base+route,wait_until='domcontentloaded')
        loc('.ruler-head').wait_for()
        page.evaluate('document.fonts.ready')
    for saved in (False, True):
        visit('')
        if saved:
            loc('.fit-pin').click()
        for entry in ('fit/4E-265-official/#fit','?fit=4E-265-official#fit'):
            visit(entry)
            first=loc('.model-row .model-select').first
            assert loc('.model-row .model-share').first.get_attribute('href').endswith('?fit=4E-265-official')
            first.click()
            model_url=urlsplit(page.url)
            assert '/model/' in model_url.path and model_url.query=='fit=4E-265-official',page.url
            page.reload(wait_until='domcontentloaded')
            loc('.ruler-head').wait_for()
            assert loc('.fit-controls select').first.input_value()=='4E'
            assert loc('.fit-controls select').last.input_value()=='265'
            assert loc('.fit-controls input').is_checked()
            assert '공유 조건' in loc('.fit-cap').inner_text()
            visit('')
            assert ('저장한 조건' in loc('.fit-cap').inner_text())==saved
            assert loc('.fit-controls select').last.input_value()=='270'
    print('공유 경로 2개 × 저장 유무 → 상세 이동·새로고침·홈 복원 4건 통과')
    visit('fit/4E-265-official/#fit')
    assert loc('.fit-controls select').first.input_value()=='4E'
    assert loc('.fit-controls select').last.input_value()=='265'
    assert loc('.fit-controls input').is_checked()
    assert '2E 270mm' in loc('.fit-watch').inner_text()
    assert '4E 265mm' in page.title()
    page.get_by_role('button',name='5mm 크게').click()
    assert '공유받은 조건(4E 265mm 제조사만)으로 돌아가요.' in loc('.fit-note').inner_text()
    visit('')
    assert '저장한 조건' in loc('.fit-cap').inner_text()
    loc('.fit-pin').click()
    if WEEK=='2026-53주':
        assert '1104542E189' in loc('.fit-more').text_content()
        assert loc('.fit-more a[href*="goodsNo=11129"]').count()==1
    size=loc('.fit-controls select').last
    inc=page.get_by_role('button',name='5mm 크게')
    dec=page.get_by_role('button',name='5mm 작게')
    for width in [280,320,390,430,899,900,1440]:
        page.set_viewport_size({'width':width,'height':844})
        size.select_option('290')
        inc.focus()
        inc.press('Enter')
        assert size.input_value()=='295' and inc.evaluate('x=>x===document.activeElement')
        if WEEK=='2026-53주':
            assert 'ASICS Novablast 6' in loc('.ruler-diff').inner_text()
            assert loc('.ruler-model[data-in=true]').count()==2
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        dec.click()
        assert size.input_value()=='290'
        inc_box=inc.bounding_box()
        assert inc_box['width']>=44 and inc_box['height']>=44
    for value,direction in [('210',dec),('350',inc)]:
        size.select_option(value)
        assert direction.get_attribute('aria-disabled')=='true'
        direction.press('Enter')
        assert size.input_value()==value
    page.set_viewport_size({'width':390,'height':844})
    size.select_option('270')
    toggle=loc('.fit-image-toggle')
    toggle.click()
    with page.expect_download() as download:
        loc('.ruler-download').click()
    file=download.value
    # macOS WebKit은 '주'를 한글 자모로 분해한 NFD 파일명을 반환한다.
    assert unicodedata.normalize('NFC',file.suggested_filename)==f'hanchisu-{WEEK}-2E-270.png',repr(file.suggested_filename)
    with open(file.path(),'rb') as fp:
        width,height=struct.unpack('>II',fp.read(24)[16:24])
        assert width==1080 and height>=1350
    size.select_option('295')
    assert not loc('.fit-image canvas').count()
    # 캔버스의 비동기 콜백이 지연돼도 새 규격으로 다시 저장할 수 있다.
    page.evaluate("() => { HTMLCanvasElement.prototype.toBlob = () => {}; }")
    toggle.press('Enter')
    loc('.ruler-download').wait_for()
    with page.expect_download() as next_download:
        loc('.ruler-download').click()
    assert next_download.value.suggested_filename.endswith('-2E-295.png')
    with open(next_download.value.path(),'rb') as fp:
        assert fp.read(8)==b'\x89PNG\r\n\x1a\n'
    assert '295mm' in loc('.fit-image canvas').get_attribute('aria-label')
    loc('.ruler-download').press('Escape')
    assert toggle.evaluate("b=>b===document.activeElement")
    loc('.manual-entry summary').click()
    loc('input[name=lengthMm]').fill('268')
    loc('input[name=widthMm]').fill('96')
    loc('.manual-entry button').click()
    loc('.fit-unavailable').wait_for()
    assert not loc('.model-ruler').is_visible()
    assert not toggle.is_visible()
    loc('label').filter(has=loc('input[name=sex][value=women]')).click()
    loc('.fit-unavailable').filter(has_text='여성용').wait_for()
    loc('.fit-unavailable button').click()
    assert '측정값 제외' in loc('.fit-cap').inner_text()
    assert size.input_value()=='270' and not loc('.fit-controls input').is_checked()
    assert not errors,errors
    print('공유 복원·눈금 이동·경계·이미지 갱신·실측과 예시 분리 통과')
    page.close()

if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('assert 검증이 필요합니다.')
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--live',action='store_true')
    cli.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
    args=cli.parse_args()
    server=None
    base=PUBLIC
    if not args.live:
        server,port=serve_dist()
        base=f'http://127.0.0.1:{port}/widefit/'
    try:
        if args.engine=='chromium':
            check_pages(base)
        with sync_playwright() as pw:
            browser=getattr(pw,args.engine).launch(executable_path=os.environ.get('CHROMIUM_PATH') if args.engine=='chromium' else None)
            verify(browser,base)
            check_detail_copy(browser,base,args.engine)
            browser.close()
    finally:
        if server:server.shutdown()
