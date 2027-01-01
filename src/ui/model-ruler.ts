import {fitSizes, type ModelRuler} from '../../scripts/lib/answer-fit.mjs';
import {el} from './dom';

export function createRuler(move: (mm:number) => void) {
  const back = el('button',{type:'button','aria-label':'5mm 작게'},['−5']);
  const next = el('button',{type:'button','aria-label':'5mm 크게'},['+5']);
  const selection = el('strong');
  const chart = el('div',{class:'ruler-plot'});
  const feedback = el('div',{class:'ruler-diff',role:'status'});
  const panel = el('section',{class:'model-ruler','aria-label':'모델별 사이즈 기록'},[
    el('div',{class:'ruler-head'},[el('b',{},['모델별 사이즈 범위']),
      el('div',{class:'ruler-steps'},[back,selection,next])]),
    chart, feedback,
  ]);
  let last: ModelRuler | undefined;
  function step(delta:number) {
    if (last && fitSizes.includes(last.mm+delta)) move(last.mm + delta);
  }
  back.onclick = () => step(-5);
  next.onclick = () => step(5);

  function render(data:ModelRuler) {
    const { mm, entries, start, end, code } = data;
    selection.textContent = `${mm}mm`;
    back.setAttribute('aria-disabled',String(mm === fitSizes[0]));
    next.setAttribute('aria-disabled',String(mm === fitSizes.at(-1)));
    const pos = (n:number) => `${100*(n-start)/(end-start)}%`;
    chart.style.setProperty('--mark',pos(mm));
    const scale = el('div',{class:'ruler-scale','aria-hidden':'true'});
    // 실제 축의 양 끝값과 5mm 단위. 비정상적으로 큰 범위를 화면 요소로 증폭하지 않는다.
    if (entries.length && end-start <= 400) {
      for (let n=start;n<=end;n+=5) {
        const tick = el('i',{class:n%10===0?'major':''});
        tick.style.left=pos(n);
        scale.append(tick);
      }
    }
    const axis = el('div',{class:'ruler-row ruler-axis'},[
      el('span',{},[`남성 ${code} · ${data.officialOnly?'제조사':'제조사·판매처'}`]),scale,
      el('span',{},['기록 (mm)']),
    ]);
    chart.replaceChildren(axis);
    for (const e of entries) {
      const bar=el('i');
      bar.style.left=pos(e.minMm);
      bar.style.width=`${100*(e.maxMm-e.minMm)/(end-start)}%`;
      const status = e.inside?'범위 안':'범위 밖';
      const row=el('div',{class:'ruler-row ruler-model','data-in':String(e.inside),'data-model':e.id},[
        el('span',{class:'ruler-name'},[e.name]),
        el('span',{class:'ruler-track','aria-hidden':'true'},[bar]),
        el('span',{class:'ruler-value'},[`${e.minMm}–${e.maxMm}`,
          el('span',{class:'sr-only'},[`mm, ${status}`]),
          el('span',{'aria-hidden':'true'},[e.inside?'✓':'×'])]),
      ]);
      chart.append(row);
    }
    if (!entries.length) chart.replaceChildren(el('p',{},['이 폭에 대조할 사이즈 기록이 없어요.']));
    const change: string[]=[];
    if (last) {
      const prev = last;
      const diff = (a:ModelRuler,b:ModelRuler) => a.entries.filter(x=>x.inside && !b.entries.some(y=>y.inside && y.id===x.id));
      const names = (items:ModelRuler['entries']) => items.map(x=>x.name).join(', ');
      const dropped=diff(prev,data);
      const added=diff(data,prev);
      if (added.length || dropped.length) {
        const why=prev.code!==code?'폭 변경':prev.officialOnly!==data.officialOnly?'출처 변경':`${prev.mm} → ${mm}mm`;
        if (dropped.length) change.push(`${why} · ${prev.code===code && prev.officialOnly===data.officialOnly?'범위 밖':'제외'}　${names(dropped)}`);
        if (added.length) change.push(`${dropped.length?'':why+' · '}추가　${names(added)}`);
      }
    }
    feedback.textContent=change.join('\n');
    last = data;
  }
  return {panel,render};
}
