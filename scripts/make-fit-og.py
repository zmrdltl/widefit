"""npm run build 후 배포할 조건별 주소 116개에 공유용 PNG를 붙인다."""
from pathlib import Path
import base64
import json
import re
import subprocess

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
HTML = """<!doctype html><html lang="ko"><meta charset="utf-8"><style>
@font-face{font-family:Pretendard;src:url(data:font/woff2;base64,FONTDATA);font-weight:45 920}
body{margin:50px 64px;color:#111318;letter-spacing:-.03em;font:720 36px Pretendard}
header,footer{display:flex;align-items:center;justify-content:space-between}
header{padding-bottom:22px;border-bottom:4px solid #111318}
header b{font-size:45px;font-weight:900} header span{font-size:30px;color:#4b5563}
section{display:flex;align-items:center;justify-content:space-between;height:173px}
svg{height:155px;color:#1d4ed8}
h1{font-size:109px;margin:0;font-weight:900;letter-spacing:-.05em}
h2{font-size:53px;letter-spacing:-.035em;margin:12px 0 18px}
p{color:#1e40af;font-size:53px;letter-spacing:-.025em;margin:0;font-weight:820;white-space:nowrap}
footer{position:absolute;left:64px;right:64px;bottom:43px;font-size:28px;
border-top:2px solid #cbd2dc;color:#4b5563;padding-top:22px}
</style><header><b>한치수</b><span></span></header><section><h1></h1>ARTWORK</section>
<h2></h2><p></p><footer><span>출처 GenRank.com</span><span>AI 답변의 2E·4E 표기와 제품 기록 대조 · 재고 미확인</span></footer></html>"""

def main():
    script = """
    import fs from 'node:fs';
    import {fitShareSpecs} from './scripts/build-static-pages.mjs';
    console.log(JSON.stringify(fitShareSpecs(JSON.parse(fs.readFileSync('src/data/snapshot.json')))));
    """
    specs = json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=ROOT))
    font = base64.b64encode((ROOT/'src/assets/fonts/PretendardVariable.woff2').read_bytes()).decode()
    shoe = re.search(r'<svg class="shoe-print".*?</svg>', (ROOT/'index.html').read_text(), re.S)
    if not shoe or len(specs)!=116:
        raise ValueError('공유 그림 입력이 불완전해요.')
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        page=browser.new_page(viewport={'width':1200,'height':630})
        page.set_content(HTML.replace('FONTDATA',font).replace('ARTWORK',shoe.group()))
        page.evaluate('document.fonts.ready')
        for spec in specs:
            folder=DIST/'fit'/spec['filter']
            path=folder/'index.html'
            html=path.read_text()
            if spec['title'] not in html or spec['description'] not in html:
                raise ValueError('스냅샷이 변경되었어요. 먼저 다시 빌드하세요.')
            page.evaluate("""s=>{
              const el=q=>document.querySelector(q)
              el('header span').textContent=[s.edition, s.source,'범위 안 '+s.inside+'종'].join('　/　')
              el('h1').textContent='남성 '+s.code+' '+s.mm+'mm'
              el('h2').textContent=s.result
              const p=el('p')
              p.textContent=s.finding
              p.style.fontSize=''
              for(let px=52;p.scrollWidth>p.clientWidth && px>=34;px--)p.style.fontSize=px+'px'
              if (p.scrollWidth>p.clientWidth || p.getBoundingClientRect().bottom>el('footer').getBoundingClientRect().top)
                throw Error('공유 그림 문구 넘침 '+s.filter)
            }""",spec)
            page.screenshot(path=str(folder/'share.png'))
            url=spec['canonical']+'share.png'
            html,n=re.subn(r'(<meta (?:property="og:image"|name="twitter:image") content=")[^"]+"',lambda m:m[1]+url+'"',html)
            if n!=2:
                raise ValueError(path)
            path.write_text(html)
        browser.close()
    print('치수별 공유 그림',len(specs))

if __name__=='__main__':
    main()
