import { createRuler } from './model-ruler';
import sizeEvidence from '../../data/size-evidence.json';
import { imageTools } from './fit-image';
import { modelRuler, coverageLabel, fitSizes, sizeCoverage, type SizeCoverage, compareGradeFilter, comparisonTitle, answerFit, answerStatus, fitChange, fitHeadline, type Fit, type Match, type WidthCode } from '../../scripts/lib/answer-fit.mjs';
import { GENRANK_RUNNING_CATEGORY_URL, OPTION_TIER_LABELS, SITE_URL } from '../../scripts/lib/page-meta.mjs';
import type { Snapshot } from '../data/types';
import { classifyWidth, suggestShoeSizes } from '../lib/grade';
import { isPlausibleMeasurement } from '../lib/measure';
import type { FootFitSpec } from '../lib/recommend';
import { validFitFilter, type StoredMeasurement } from '../lib/storage';
import { questionPagePath, sharedFitFrom, withSharedFit } from '../lib/url-state';
import { el } from './dom';
import { copyToClipboard } from './store-card-view';

function link(href: string, text: string) {
  return el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, [text]);
}

function proof(row: Match, mm: number) {
  const { model, range, record } = row;
  const copy = el('button', { type: 'button', class: 'fit-copy' }, ['매장 질문 복사']);
  const say = `${model.name} 남성 ${record.option} ${mm}mm를 신어 볼 수 있을까요?`;
  const status = el('span', { role: 'status' });
  copy.onclick = async () => {
    status.textContent = (await copyToClipboard(say)) ? '복사했어요' : say;
  };
  // 주간 응답의 모델명은 시리즈다. 국내 기록이 입증하는 세대와 폭만 별도로 표시한다.
  const evidence = sizeEvidence.find(item => item.modelUrl === record.url && item.option === record.option
    && item.sex === record.sex && item.minMm === range.minMm && item.maxMm === range.maxMm
    && item.url.startsWith('https://'));
  const koreanRange = evidence ? [link(evidence.url, `${evidence.generation} 국내 치수 ↗`)] : [];
  const source = record.url?.startsWith('https://')
    ? link(record.url, `${OPTION_TIER_LABELS[record.tier]} ↗`)
    : '판매처 기록 · 직접 링크 미확인';
  return el('li', {}, [
    el('strong', {}, [model.name]),
    ` · ${record.option} ${range.minMm}–${range.maxMm}mm`,
    el('div', { class: 'fit-actions' }, [...koreanRange, source, link(model.url, 'GenRank ↗'), copy]),
    ...(evidence ? [el('small',{},[`${evidence.source} · 품번 ${evidence.sku} · ${evidence.checkedAt} 확인`])] : []),
    status,
  ]);
}

function questions(snap: Snapshot, result: Fit) {
  const list = el('div', { class: 'fit-questions' });
  for (const q of snap.questions.filter(q => q.role === 'shoe')) {
    const rows = result.rows.filter(r => r.answer.questionId === q.id);
    const wide = rows.filter(r => r.answer.wideMention);
    const hits = wide.filter(r => r.matches.length);
    const byQuestion = el('details', {}, [
      el('summary', {}, [q.text, el('small', {}, [
        `발볼 언급 ${wide.length}/${rows.length}편 · 그중 범위 일치 ${hits.length}편`,
      ])]),
      link(q.url, 'GenRank 질문 원문 ↗'),
      el('a', { href: withSharedFit(questionPagePath(q.slug ?? q.id),location.href) }, ['질문별 신발 보기']),
    ]);
    for (const {answer, matches} of rows) {
      const ai = snap.panel?.find(p => p.id === answer.aiId);
      const verdict = !answer.wideMention ? '발볼 미언급 · 집계 제외'
        : matches.length ? matches.map(m => m.model.name).join(' · ') : '일치 기록 미확인';
      byQuestion.append(el('p', {}, [
        el('b', {}, [ai?.name ?? answer.aiId]), ' · ', verdict,
        el('small', {}, [answer.excerpt || '발췌 없음']),
      ]));
    }
    list.append(byQuestion);
  }
  return list;
}

function gradeComparison(snap: Snapshot, result: Fit, width: WidthCode, mm: number, narrowFirst: boolean) {
  const comparison = compareGradeFilter(result);
  const { broad, narrow, missed } = comparison;
  // 접힌 요약만 봐도 규격·답변 범위·전후 모델 수·빠진 이유·근거 등급을 읽게 한다.
  const first = missed[0]?.hit;
  const view = el('details', { class: 'fit-discovery' }, [
    el('summary', {}, [
      el('span', {class:'fit-missing-scope'}, broad.models.length ? [
        `${width}·${mm}mm · `,
        el('small', {class:'fit-missing-range'}, [`발볼 ${broad.answers}편 → 2E·4E 표기 ${narrow.answers}편`]),
        ' · ', el('b', {}, [`${broad.models.length}종 → ${narrow.models.length}종`]),
      ] : [`${width}·${mm}mm · 발볼을 언급한 답에서 일치 기록을 못 찾았어요`]),
      ...(first ? [el('span', {class:'fit-missing-name'}, [
        first.model.name + (missed.length > 1 ? ` 외 ${missed.length-1}개` : ''),
        el('small', {class:'fit-missing-change'}, [
          // 복수 누락이면 이 이유·근거가 첫 모델만의 것임을 밝힌다(나머지는 펼쳐서 확인).
          (missed.length > 1 ? `${first.model.name} 기준 · ` : '') +
          `발볼 답 ${missed[0]!.answers.length}편에 2E·4E 표기 없음 · ${OPTION_TIER_LABELS[first.record.tier]} ${first.range.minMm}–${first.range.maxMm}mm`,
        ]),
      ])] : []),
    ]),
    el('p', {}, ['같은 답변을 두 방식으로 골라 보세요. 폭 표기는 답변 전체에서 찾아요.']),
  ]);
  const all = el('button', { type: 'button' }, [`발볼 언급 ${broad.answers}편`]);
  const coded = el('button', { type: 'button' }, [`2E 또는 4E 표기 ${narrow.answers}편`]);
  const delta = el('div', { class: 'fit-delta', role: 'status' });
  function show(strict: boolean) {
    all.setAttribute('aria-pressed', String(!strict));
    coded.setAttribute('aria-pressed', String(strict));
    const slice = strict ? narrow : broad;
    delta.replaceChildren(
      el('b', {}, [`${slice.answers}편 중 ${slice.hits}편 일치 · 중복을 뺀 모델 ${slice.models.length}개`]),
      el('p', {}, [slice.models.map(m => m.model.name).join(' · ') || '이 답변들에서 조건에 맞는 범위 기록을 찾지 못했어요.']),
      ...(missed.length ? [el('div', {class:'filter-diff'}, [
        strict ? '빠짐 · ' : '등급 표기가 없어도 포함 · ',
        missed.map(m=>m.hit.model.name).join(', '),
      ])] : []),
    );
  }
  all.onclick = () => show(false);
  coded.onclick = () => show(true);
  show(narrowFirst);
  view.append(el('div', { class: 'fit-switch', role: 'group', 'aria-label': '답변 선택 기준' }, [all, coded]), delta);
  if (!broad.models.length) view.append(el('small', {}, ['조사한 모델만 비교해요. 기록이 부족하거나 사이즈가 범위 밖이면 집계에서 빠져요.']));
  for (const {hit: {model, record, range}, answers} of missed) {
    const evidence = el('div', { class:'fit-trail' }, [
      el('b', {}, [model.name]),
      el('p', {}, [`발볼을 언급하며 이 모델을 든 ${answers.length}편에 2E나 4E 표기가 한 번도 없어요.`]),
      el('p', {}, [`남성 ${record.option} 기록 ${range.minMm}–${range.maxMm}mm에 ${mm}mm가 들어가요.`]),
      el('small', {}, [[record.sku, record.checkedAt && `${record.checkedAt} 확인`, '현재 재고 미확인'].filter(Boolean).join(' · ')]),
      el('div', {class: 'fit-actions'}, [
        record.url?.startsWith('https://') ? link(record.url, `${OPTION_TIER_LABELS[record.tier]} ↗`) : '판매처 기록 · 직접 링크 미확인',
        link(model.url, 'GenRank 모델 ↗'),
      ]),
    ]);
    for (const q of snap.questions) {
      const names = answers.filter(a => a.questionId === q.id).map(a => snap.panel?.find(p => p.id === a.aiId)?.name ?? a.aiId);
      if (names.length) evidence.append(link(q.url, `${q.text} ↗`), el('small', {}, [names.join(' · ')]));
    }
    view.append(evidence);
  }
  view.append(el('small', {}, ['폭 표기가 있어도 같은 모델을 가리킨다는 보장은 없어요. AI 답변과 별도로 조사한 폭·사이즈 기록을 대조했어요.']));
  return view;
}

// 같은 축에서 두 폭을 읽는다. 선이 없는 치수와 차이가 없는 치수를 구분한다.
function sizeGuide(rows: SizeCoverage[], width: WidthCode, mm: number, official: boolean,
    choose: (width: WidthCode, mm: number) => void) {
  const summary = el('summary', {}, [
    el('span', {class:'size-caption'}, ['폭 등급이 적힌 답만 볼 때 모델이 빠지는 치수']),
  ]);
  const guide = el('details', {class: 'size-guide'}, [summary]);
  for (const row of rows) {
    const strip = el('span', {class:'size-scale'});
    for (const point of row.sizes) {
      const kind = point.missing.length ? 'lost' : point.before ? 'kept' : 'unknown';
      strip.append(el('i', {class:kind, ...(point.mm === mm ? {'data-current':'true'} : {})}));
    }
    summary.append(el('span', {class:'sr-only'}, [coverageLabel(row)]),
      el('span', {class:'size-row','aria-hidden':'true'}, [
        el('b', {}, [row.code]), strip,
        el('strong', {}, [row.comparable ? `${row.affected} / ${row.comparable}` : '자료 없음']),
      ]));
  }
  summary.append(el('span', {class:'size-axis', 'aria-hidden':'true'}, [
    el('span',{},['210']), el('span',{},['280']), el('span',{},['350']),
  ]));
  const missing = rows.map(row => row.sizes.length-row.comparable);
  summary.append(el('span',{class:'size-key'},[
    missing[0]===missing[1] ? `빠진 치수 / 비교 가능한 치수 · 폭별 ${missing[0]}개는 자료 부족` :
      `빠진 치수 / 비교 가능한 치수 · 자료 부족 2E ${missing[0]}개, 4E ${missing[1]}개`,
  ]));
  const lens = official ? '제조사' : '제조사·판매처';
  guide.append(el('p', {}, [
    `남성 ${lens} 기록 · 210~350mm를 5mm씩 살폈어요. 발볼을 언급한 답에서 해당 치수에 맞는 범위 기록이 하나라도 있어야 비교할 수 있어요.`,
  ]), el('p', {}, [
    '2E나 4E가 적힌 답만 남겼을 때 모델이 빠지는 치수는 긴 선, 그대로면 짧은 선, 비교할 기록이 없으면 점으로 표시했어요.',
  ]));
  const table = el('table', {}, [
    el('caption', {}, ['모델 수 변화 · 숫자를 누르면 해당 조건으로 이동']),
    el('thead', {}, [el('tr', {}, [el('th',{scope:'col'},['사이즈']),
      ...rows.map(row => el('th', {scope:'col'}, [row.code]))])]),
  ]);
  const body = el('tbody');
  for (const [index, size] of fitSizes.entries()) {
    if (!rows.some(row => row.sizes[index]!.before)) continue;
    const tr = el('tr', {}, [el('th', {scope:'row'}, [`${size}mm`])]);
    for (const row of rows) {
      const point = row.sizes[index]!;
      const cell = el('td');
      if (point.before === 0) {
        cell.textContent = '자료 없음';
      } else {
        const action = el('button', {
          type: 'button', 'data-size': `${row.code}-${size}`,
          'aria-label': `남성 ${row.code} ${size}mm · 모델 ${point.before}개에서 ${point.after}개로 · 이 조건 보기`,
          class: point.missing.length ? 'lost' : 'kept',
        }, [`${point.before} → ${point.after}`]);
        if (row.code === width && mm === size) action.setAttribute('aria-current', 'true');
        action.onclick = () => choose(row.code, size);
        cell.append(action);
      }
      tr.append(cell);
    }
    body.append(tr);
  }
  if (body.childElementCount) {
    table.append(body);
    guide.append(table);
  }
  guide.append(el('small', {}, ['표에는 비교 가능한 치수만 표시해요. 범위 안의 모든 치수가 판매 중이라는 뜻은 아니에요. 저장된 조건은 직접 바꿀 때까지 유지돼요.']));
  return guide;
}

function changes(prev: Snapshot | null, now: Snapshot, before: Fit | null, after: Fit, returning: boolean) {
  const diff = fitChange(before, after);
  if (!diff || !before || !prev) return el('p', {}, ['이전 측정 자료가 부족해 변화를 비교할 수 없어요.']);
  const names = (items: Match[]) => items.map(m => m.model.name).join(', ') || '없음';
  const a = prev.meta;
  const b = now.meta;
  const note = a.methodologyVersion === b.methodologyVersion ? '' :
    `측정 기준도 ${a.methodologyVersion} → ${b.methodologyVersion}로 바뀌었어요. `;
  const short = (items: Match[]) => items[0]!.model.name + (items.length > 1 ? ` 외 ${items.length - 1}개` : '');
  const delta = [diff.entered.length ? `추가 · ${short(diff.entered)}` : '',
    diff.dropped.length ? `제외 · ${short(diff.dropped)}` : ''].filter(Boolean).join(' / ') || '모델 변동 없음';
  const title = el('summary', {}, [`${a.edition} → ${b.edition} · ${before.matches.length} → ${after.matches.length}개`]);
  if (returning) title.append(el('strong', {}, [delta]));
  title.append(el('span', {class:'week-key'}, [note ? `답변·기록 변화 · 측정 기준 ${a.methodologyVersion} → ${b.methodologyVersion}` : 'AI 답변과 제품 기록의 변화 · 재고 미확인']));
  return el('details', { class: 'fit-week' }, [
    title,
    el('p', {}, ['같은 폭·사이즈로 비교했어요. 모델 ID를 기준으로 세요.']),
    el('p', {}, [`새로 포함 · ${names(diff.entered)}`]),
    el('p', {}, [`그대로 · ${names(after.matches.filter(row=>before.matches.some(prior=>prior.model.id===row.model.id)))}`]),
    el('p', {}, [`목록에서 빠짐 · ${names(diff.dropped)}`]),
    el('small', {}, [note + '표기나 추천 목록이 달라질 수 있어요. 신상품이나 품절 여부는 매장에 확인하세요.']),
  ]);
}

type FitMemory = { read(): string | undefined; save(next?: string): boolean };

export function mountFit(root: HTMLElement, snap: Snapshot, prev: Snapshot | null, memory?: FitMemory) {
  const status = answerStatus(snap);
  if (status !== 'ok') {
    root.textContent = status === 'inconsistent'
      ? '답변과 AI 집계가 달라 비교를 보류했어요.' : '이번 주에 대조할 답변이 없어요.';
    return { update() {} };
  }
  const code = el('select', { 'aria-label': '남성 발볼 옵션' }, [
    el('option', {value: '2E'}, ['2E 넓음']), el('option', {value: '4E'}, ['4E 아주 넓음']),
  ]);
  const size = el('select', { 'aria-label': '신발 사이즈' });
  for (const mm of fitSizes) size.add(new Option(`${mm}mm`, String(mm)));
  size.value = '270';
  const official = el('input', { type: 'checkbox' });
  const preset = sharedFitFrom(new URL(location.href));
  const pin = el('button', {type:'button', class:'fit-pin'});
  const tip = el('span', {role:'status'});
  const share = el('div', {class:'fit-share'});
  const image = imageTools();
  const savedFilter = el('div', {class:'fit-watch'}, [pin, tip, share, image.trigger]);
  function condition() {
    return `${code.value}-${size.value}${official.checked ? '-official' : ''}`;
  }
  function formatCondition(saved: string) {
    const [width, mm, strict] = saved.split('-');
    return `${width} ${mm}mm${strict ? ' 제조사만' : ''}`;
  }
  function updatePin() {
    const saved = memory?.read();
    const same = saved === condition();
    pin.textContent = same ? '저장 해제' : saved ? '이 조건으로 변경' : '내 조건 저장';
    tip.textContent = !saved ? '이 두 값만 저장하면 다음 주에 바뀐 모델을 비교해요' : same
      ? '이 기기에 저장했어요'
      : `저장된 조건 · ${formatCondition(saved)}`;
  }
  pin.onclick = () => {
    const clear = memory?.read() === condition();
    if (!memory?.save(clear ? undefined : condition())) {
      tip.textContent = '저장 공간을 사용할 수 없어요. 변경되지 않았어요.';
      return;
    }
    if (basis.textContent === '저장한 조건 · 남성') {
      basis.textContent = '직접 선택 · 남성';
      body.querySelector('.fit-week summary strong')?.remove();
    }
    updatePin();
    if (clear) tip.textContent = '저장한 조건을 지웠어요.';
  };
  const basis = el('span');
  const live = el('div', { 'aria-live': 'polite', 'aria-atomic': 'true' });
  const body = el('div');
  const detail = el('details', { class: 'fit-more' });
  const note = el('p', { class: 'fit-note' });
  const unavailable = el('div', {class:'fit-unavailable',role:'status'});
  unavailable.hidden=true;
  const area=el('div', {class:'fit-area'}, [
    el('div', { class: 'fit-cap' }, [basis, link(GENRANK_RUNNING_CATEGORY_URL, `${snap.meta.edition} · GenRank ↗`)]),
    el('div', { class: 'fit-controls' }, [code, size, el('label', {}, [official, '제조사만'])]),
    live, note, body, detail,
  ]);
  root.replaceChildren(unavailable,area);
  const ruler = createRuler(mm => {
    size.value = String(mm);
    basis.textContent = '직접 선택 · 남성';
    draw();
  });
  const aside = document.querySelector('.hero-example');
  const desktop = window.matchMedia('(min-width:900px)');
  function placeRuler(){
    if (desktop.matches && aside) aside.prepend(ruler.panel);
    else note.after(ruler.panel);
  }
  desktop.addEventListener('change', placeRuler);
  placeRuler();

  const guides = new Map<boolean, SizeCoverage[]>();
  function choose(width: WidthCode, mm: number) {
    code.value = width;
    size.value = String(mm);
    basis.textContent = '직접 선택 · 남성';
    draw();
    code.focus({preventScroll:true});
    root.scrollIntoView({block:'start', behavior:'instant'});
  }
  function draw() {
    unavailable.hidden=true;
    unavailable.replaceChildren();
    area.hidden=false;
    ruler.panel.hidden=false;
    updatePin();
    const width = code.value as WidthCode;
    const mm = Number(size.value);
    const result = answerFit(snap, width, mm, official.checked);
    const records = modelRuler(snap,width,mm,official.checked);
    if (!result || !records) return;
    ruler.render(records);
    image.update(records);
    const bars = el('div', { class: 'fit-bars', 'aria-hidden': 'true' });
    for (const r of result.rows) {
      bars.append(el('i', { class: !r.answer.wideMention ? 'skip' : r.matches.length ? 'hit' : 'miss' }));
    }
    const legend = el('div', { class: 'fit-legend' }, [
      el('b', {}, [`범위 일치 ${result.hits}`]), `미확인 ${result.mentioned-result.hits}`,
      el('span', {}, [`발볼 미언급 ${result.rows.length-result.mentioned}`]),
    ]);
    live.replaceChildren(
      el('h2', {}, [`${width} ${mm}mm · ${result.matches.length ? `범위 일치 ${result.matches.length}종` : '범위 기록 없음'}`]),
      el('p', {class:'fit-response'}, [result.hits
        ? `발볼 언급 ${result.mentioned}편 중 ${result.hits}편에 일치 모델이 나와요.`
        : result.mentioned ? `발볼을 언급한 ${result.mentioned}편에 일치 모델이 없어요.` : fitHeadline(result)]),
    );
    note.textContent = `전체 러닝화 질문 ${snap.stats!.shoeQuestionCount}개 · ${result.rows.length}편 · ${official.checked ? '제조사' : '제조사·판매처'} 기록 · 재고 미확인`;
    if (preset && basis.textContent === '직접 선택 · 남성' && preset !== condition()) {
      note.textContent += ` 새로 열면 공유받은 조건(${formatCondition(preset)})으로 돌아가요. 지금 조건은 ‘링크 복사’로 보낼 수 있어요.`;
    }
    const weekOpen = body.querySelector<HTMLDetailsElement>('.fit-week')?.open ?? false;
    const old = body.querySelector<HTMLDetailsElement>('.fit-discovery');
    const discovery = gradeComparison(snap, result, width, mm, old?.querySelector('.fit-switch button:last-child')?.getAttribute('aria-pressed') === 'true');
    discovery.open = old?.open ?? false;
    const prior = prev ? answerFit(prev, width, mm, official.checked) : null;
    const returning = basis.textContent === '저장한 조건 · 남성';
    const week = changes(prev, snap, prior, result, returning);
    if (week instanceof HTMLDetailsElement) week.open = weekOpen;
    if (!guides.has(official.checked)) guides.set(official.checked, sizeCoverage(snap, official.checked)!);
    const rows = guides.get(official.checked)!;
    const guide = sizeGuide(rows, width, mm, official.checked, choose);
    body.replaceChildren(...(returning ? [week, discovery] : [discovery]), savedFilter, image.preview, guide);
    if (!returning) body.append(week);
    const copy = el('button', {type:'button', 'aria-label':'폭·사이즈와 비교 링크 복사'}, ['링크 복사']);
    const copyNote = el('span', {role:'status', class:'fit-copy-status'});
    share.replaceChildren(copy);
    savedFilter.querySelector('.fit-copy-status')?.remove();
    savedFilter.append(copyNote);
    copy.onclick = async () => {
      // 발 길이·발볼 원측정값, 찜, 기존 주소 파라미터를 복사하지 않는다.
      const url = new URL(SITE_URL);
      const filter = condition();
      if (import.meta.env.DEV) url.searchParams.set('fit', filter);
      else url.pathname += `fit/${filter}/`;
      url.hash = 'fit';
      const comparison = compareGradeFilter(result);
      const lost = comparison.missed.map(m => m.hit.model.name).join(', ');
      const finding = lost ? `폭 등급이 적힌 답만 보면 빠지는 모델 · ${lost}` : comparisonTitle(comparison);
      const stats = rows.map(coverageLabel).join('. ');
      const summary = result.hits
        ? `${fitHeadline(result)}이 별도로 조사한 사이즈 범위에 드는 모델을 언급했어요.`
        : result.mentioned ? `발볼을 언급한 ${result.mentioned}편에서 별도로 조사한 사이즈 범위에 드는 모델을 찾지 못했어요.`
        : fitHeadline(result);
      const text = [
        `남성 ${width} ${mm}mm · ${official.checked ? '제조사만' : '제조사·판매처'} · ${snap.meta.edition}`,
        summary, 'AI의 사이즈 추천이나 현재 재고를 뜻하지 않아요.', finding,
        `2E나 4E가 적힌 답만 보면 ${stats}.`,
        `최신 주로 다시 보기 ${url}`,
      ].join('\n');
      copyNote.textContent = (await copyToClipboard(text)) ? '링크를 복사했어요' : text;
    };
    const proofList = el('ul');
    for (const row of result.matches) proofList.append(proof(row, mm));
    detail.replaceChildren(
      el('summary', {}, [`범위에 든 모델 ${result.matches.length}개 · 답변 ${result.rows.length}편 확인`]),
      el('p', {}, [`남성 ${width} ${mm}mm · ${snap.meta.edition} 전체 답변 기준이에요. 발볼을 언급하지 않은 답의 모델도 포함해요.`]),
      proofList,
      el('p', {class:'fit-key'}, [`AI 답변 ${result.rows.length}편 · 막대 하나가 답변 한 편이에요.`]),
      bars, legend,
      el('p', {class:'fit-rule'}, [
        `러닝화 질문 ${snap.stats!.shoeQuestionCount}개에서 AI ${snap.stats!.minAiCount}개 이상이 언급한 ${snap.models.length}개 모델만 대조해요. `,
        '같은 답에 여러 모델이 나와도 한 번만 세요. AI가 사이즈까지 말했거나 해당 신발을 보증했다는 뜻은 아니에요. ',
        '‘와이드’나 다른 폭으로 대신하지 않아요. 미확인에는 자료 부족과 범위 밖이 모두 포함돼요.',
      ]),
      questions(snap, result),
    );
    if (!result.matches.length) proofList.append(el('li', {}, ['이 조건의 범위 기록을 못 찾았어요. ', el('a', {href:'#cross'}, ['다른 폭과 미확인 모델 보기'])]));
  }
  code.onchange = size.onchange = official.onchange = () => { basis.textContent = '직접 선택 · 남성'; draw(); };
  let last = '';
  return {
    update(current: FootFitSpec | null, saved?: StoredMeasurement | null) {
      const stored = !current && saved && isPlausibleMeasurement(saved.lengthMm, saved.widthMm) && (saved.source === 'manual' || saved.source === 'photo') ? saved : null;
      const spec = current ?? (stored && {
        ...classifyWidth(stored.lengthMm, stored.widthMm, stored.sex), requestedSizeMm: suggestShoeSizes(stored.lengthMm)[0],
      });
      const supported = spec?.sex === 'men' && (spec.grade === 'wide' || spec.grade === 'extraWide') &&
        spec.requestedSizeMm != null && spec.requestedSizeMm >= 210 && spec.requestedSizeMm <= 350;
      const label = !supported ? (spec ? '남성 예시 · 측정값 제외' : '사이즈 예시 · 남성')
        : stored ? '지난 측정 · 남성' : '화면 측정값 · 남성';
      // 지난 측정은 첫 진입 때만 기본값으로 쓴다. 다른 탭의 측정·삭제로
      // 현재 보고 있는 공유 링크나 직접 고른 조건을 바꾸지 않는다.
      const key = current ? [label, current.grade, current.sex, current.requestedSizeMm].join('/') : 'browsing';
      if (last === key) {
        const pinChanged = basis.textContent === '저장한 조건 · 남성' && memory?.read() !== condition();
        const storedChanged = basis.textContent === '지난 측정 · 남성' && (!supported ||
          code.value !== (spec.grade === 'extraWide' ? '4E' : '2E') || size.value !== String(spec.requestedSizeMm));
        if (pinChanged || storedChanged) {
          basis.textContent = '직접 선택 · 남성';
          body.querySelector('.fit-week summary strong')?.remove();
        }
        updatePin();
        return;
      }
      const useLink = validFitFilter(preset);
      const initial = useLink ? preset : memory?.read();
      if (!last && !current && validFitFilter(initial)) {
        last = key;
        const parts = initial.split('-');
        code.value = parts[0]!;
        size.value = parts[1]!;
        official.checked = parts[2] === 'official';
        basis.textContent = useLink ? '공유 조건 · 남성' : '저장한 조건 · 남성';
        draw();
        return;
      }
      last = key;
      if (spec && !supported) {
        const reason = spec.sex !== 'men' ? '여성용 사이즈를 대조할 제품 기록이 부족해요.'
          : spec.grade !== 'wide' && spec.grade !== 'extraWide' ? '측정한 발볼은 남성 2E·4E에 해당하지 않아요.'
          : '신발 사이즈가 비교 범위인 210~350mm에 들지 않아요.';
        const example=el('button',{type:'button',class:'btn'},['남성 2E 270mm 예시 열기']);
        unavailable.replaceChildren(el('h2',{},['이 측정값으로는 비교를 보류해요']),el('p',{},[reason]),
          el('a',{href:'#cross'},['측정 결과로 신발 확인하기']),example);
        unavailable.hidden=false;
        area.hidden=true;
        ruler.panel.hidden=true;
        example.onclick=()=>{
          code.value='2E';
          size.value='270';
          official.checked=false;
          basis.textContent='남성 예시 · 측정값 제외';
          draw();
          code.focus();
        };
        return;
      }
      basis.textContent = label;
      code.value = supported && spec.grade === 'extraWide' ? '4E' : '2E';
      size.value = supported ? String(spec.requestedSizeMm) : '270';
      draw();
    },
  };
}
