import type {ModelRuler} from '../../scripts/lib/answer-fit.mjs';
import {el} from './dom';

// 파일에는 선택한 신발 규격과 공개된 기록만 담는다. 현재 URL, 원측정값, 찜은 읽지 않는다.
export async function drawFitImage(data:ModelRuler):Promise<HTMLCanvasElement> {
  const {code,mm,entries,edition,officialOnly,start,end}=data;
  await document.fonts.ready;
  const paper=el('canvas');
  paper.width=1080;
  paper.height=1350+Math.max(entries.length-4,0)*113;
  const ctx=paper.getContext('2d');
  if (!ctx) throw Error('Canvas unavailable');
  const ink='#111318',blue='#1D4ED8',grey='#4B5563',line='#CBD2DC';
  function rect(x:number,y:number,w:number,h:number,color:string){
    ctx!.fillStyle=color;
    ctx!.fillRect(x,y,w,h);
  }
  function text(label:string,x:number,y:number,px:number,weight=650,color=ink,right=false,max=944){
    const c=ctx!;
    c.textAlign=right?'right':'left';
    c.fillStyle=color;
    c.font=`${weight} ${px}px Pretendard, sans-serif`;
    c.fillText(label,x,y,max);
  }
  const at=(n:number)=>66+948*(n-start)/(end-start);
  const inside=entries.filter(x=>x.inside);
  const broad=inside.filter(x=>x.wide);
  const lost=inside.filter(x=>x.missed);
  const title=lost.length?`폭 등급이 적힌 답만 보면 ${lost.length}종을 놓쳐요`:
    broad.length?'폭 등급이 적힌 답만 봐도 모델은 같아요':'발볼 관련 답과 대조할 모델이 없어요';
  const source=officialOnly?'제조사':'제조사·판매처';
  const foot=paper.height-265;
  rect(0,0,paper.width,paper.height,'white');
  rect(66,71,21,21,blue);
  text('한치수',108,101,52,900);
  text(`${edition}   /   남성   /   ${source}`,1014,97,32,660,grey,true);
  rect(66,143,948,5,ink);
  text(`${code}   ${mm}mm`,62,285,127,900,ink,false,720);
  const svg=document.querySelector<SVGSVGElement>('.shoe-print');
  if (svg) {
    // 자체 벡터 경로를 그대로 사용한다. 외부 이미지나 입력한 사진은 필요 없다.
    ctx.save();
    ctx.translate(784,154);
    ctx.scale(1.39,1.39);
    for(const path of svg.querySelectorAll('path')){
      ctx.save();
      const transform=path.parentElement?.getAttribute('transform');
      if (transform?.startsWith('rotate')) {
        ctx.translate(82,64);ctx.rotate(-Math.PI/18);ctx.translate(-82,-64);
      }
      const shape=new Path2D(path.getAttribute('d')!);
      ctx.lineWidth=Number(path.getAttribute('stroke-width')||path.parentElement?.getAttribute('stroke-width')||2);
      ctx.lineJoin='round';ctx.lineCap='round';
      if(path.hasAttribute('stroke-dasharray'))ctx.setLineDash([2,3]);
      ctx.strokeStyle=path.getAttribute('stroke')==='white'?'white':blue;
      if(path.hasAttribute('fill')){
        ctx.fillStyle=path.getAttribute('fill')==='currentColor'?blue:'white';ctx.fill(shape);
      }
      ctx.stroke(shape);ctx.restore();
    }
    ctx.restore();
  }
  text(title,66,382,54,840,blue);
  text(`사이즈 범위 안 ${inside.length}종   /   발볼 언급 답 ${broad.length}종  →  등급 표기 답 ${broad.length-lost.length}종`,66,448,34,650);
  rect(66,506,948,2,line);
  text('모델별 기록',66,562,32,740);
  text('선택한 사이즈   /   mm',1014,562,30,680,blue,true);
  if (entries.length===0) text('대조할 수 있는 제품 기록이 없어요.',66,773,43,660,grey);
  entries.forEach((e,i)=>{
    const y=645+i*113;
    const color=e.missed?blue:e.inside?ink:grey;
    text(e.name,66,y,40,800,color,false,514);
    const state=e.missed?'등급 조건에서 빠짐':!e.inside?'범위 밖':e.wide?'두 기준 모두':'발볼 언급 답 없음';
    text(state,800,y,28,690,color,true,216);
    text(`${e.minMm}–${e.maxMm}`,1014,y,33,700,color,true,184);
    rect(66,y+47,948,3,line);
    if(end-start<=400)for(let k=start;k<=end;k+=5)rect(at(k)-1,y+37,2,24,line);
    rect(at(e.minMm)-2,y+42,at(e.maxMm)-at(e.minMm)+4,12,color);
    for(const edge of [e.minMm,e.maxMm])rect(at(edge)-2,y+33,4,30,color);
    rect(at(mm)-3,y+24,6,48,blue);
    ctx.fillStyle=blue;ctx.beginPath();ctx.moveTo(at(mm),y+30);
    ctx.lineTo(at(mm)-12,y+15);ctx.lineTo(at(mm)+12,y+15);ctx.fill();
  });
  rect(66,foot,948,4,ink);
  text('AI 답변 전체에서 2E·4E 표기를 찾고 제품 기록과 대조했어요.',66,foot+65,32,620);
  text('AI의 치수 추천이나 현재 재고를 뜻하지 않아요.',66,foot+113,32,620,grey);
  text('출처  GenRank.com',66,foot+201,33,800);
  const path=`zmrdltl.github.io/widefit/fit/${code}-${mm}${officialOnly?'-official':''}/`;
  text(path,1014,foot+201,28,700,blue,true,562);
  paper.setAttribute('role','img');
  paper.setAttribute('aria-label',`남성 ${code} ${mm}mm · ${source} · ${edition} · ${title} · ${lost.map(x=>x.name).join(', ')}`);
  return paper;
}

// 일부 브라우저에서 유휴 시간에 처리하는 toBlob 콜백이 오지 않을 때만 직접 인코딩한다.
function encodePng(canvas:HTMLCanvasElement):Promise<Blob|null>{
  return new Promise((resolve,reject)=>{
    const fallback=window.setTimeout(()=>{
      try{
        const base64=canvas.toDataURL('image/png').split(',')[1];
        if(!base64)throw Error('PNG encoding failed');
        const bytes=Uint8Array.from(atob(base64),char=>char.charCodeAt(0));
        resolve(new Blob([bytes],{type:'image/png'}));
      }catch(error){reject(error);}
    },1000);
    try{
      canvas.toBlob(blob=>{
        window.clearTimeout(fallback);
        resolve(blob);
      },'image/png');
    }catch(error){
      window.clearTimeout(fallback);
      reject(error);
    }
  });
}

export function imageTools(){
  const trigger=el('button',{type:'button',class:'fit-image-toggle','aria-controls':'fit-image','aria-expanded':'false'},['비교 이미지']);
  const preview=el('div',{id:'fit-image',class:'fit-image'});
  const status=el('p',{role:'status'});
  const save=el('a',{class:'ruler-download'},['PNG 저장']);
  const send=el('button',{type:'button'},['이미지 공유']);
  const close=el('button',{type:'button'},['닫기']);
  const actions=el('div',{class:'image-actions'},[save,send,close]);
  preview.hidden=true;
  let data:ModelRuler;
  let sequence=0;
  function hide(){
    sequence++;
    if(save.hasAttribute('href')) URL.revokeObjectURL(save.href);
    save.removeAttribute('href');
    send.onclick=null;
    preview.hidden=true;
    preview.replaceChildren();
    trigger.setAttribute('aria-expanded','false');
  }
  close.onclick=()=>{hide();trigger.focus()};
  preview.onkeydown=e=>{if(e.key==='Escape')close.click()};
  trigger.onclick=async()=>{
    if(!preview.hidden){ hide();return; }
    const ticket=++sequence;
    const view=data;
    trigger.setAttribute('aria-expanded','true');
    preview.hidden=false;
    status.textContent='이미지를 만드는 중이에요.';
    preview.replaceChildren(status);
    try {
      const canvas=await drawFitImage(view);
      const blob=await encodePng(canvas);
      if(ticket!==sequence)return;
      if(!blob)throw Error('PNG encoding failed');
      save.href=URL.createObjectURL(blob);
      save.download=`hanchisu-${view.edition}-${view.code}-${view.mm}${view.officialOnly?'-official':''}.png`;
      send.hidden=true;
      try{
        const files=[new File([blob],save.download,{type:blob.type})];
        if(navigator.share && navigator.canShare?.({files})){
          send.hidden=false;
          send.onclick=async()=>{
            try{await navigator.share({files});}
            catch(err){if(ticket===sequence && (err as Error).name!=='AbortError')status.textContent='공유 창을 열지 못했어요. PNG를 저장해 주세요.';}
          };
        }
      }catch{ /* 파일 공유를 지원하지 않아도 다운로드할 수 있다. */ }
      status.textContent='고른 신발 규격과 공개 자료만 담았어요. 발 사진과 실측값은 들어가지 않아요.';
      preview.replaceChildren(status,canvas,actions);
      preview.scrollIntoView({block:'nearest',behavior:'instant'});
    }catch{
      if(ticket!==sequence)return;
      status.textContent='이미지를 만들지 못했어요. 링크 복사를 이용해 주세요.';
      preview.replaceChildren(status,close);
    }
  };
  return {trigger,preview,update(next:ModelRuler){hide(); data=next;}};
}
