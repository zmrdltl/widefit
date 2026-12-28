/**
 * 03 구매 전 꼭 확인할 것 — 답 원문에서 센 수치. 샘플과 공개 페이지에서 확인한 사실을
 * 태그로 구분해 보여준다. 아래 접이식 블록에 인용 출처 요약을 붙인다.
 */

import type { Snapshot } from '../data/types';
import { el } from './dom';
import { unspokenLinks, type GenrankLinkItem } from './genrank-links';

/** 인용 유형 키(GenRank API 영문 값)를 화면에 보여 줄 한국어 이름으로 바꾼다. */
const CITATION_TYPE_KO: Record<string, string> = {
  other: '기타',
  shopping: '쇼핑',
  portal: '포털',
  social: '소셜',
  community: '커뮤니티',
  media: '매체',
};

export function citationTypeLabel(type: string): string {
  return CITATION_TYPE_KO[type] ?? type;
}

export function mountUnspoken(root: HTMLElement, snapshot: Snapshot): void {
  const mockLabel = snapshot.meta.mockLabel ?? '[샘플 데이터 — API 프로브 대기]';
  const list = el('ol', { class: 'unspoken-list' });
  const basisList = el('ol', { class: 'fact-basis-list' });

  // 수치 바로 옆에 그 수치를 만든 GenRank 원문 링크를 붙인다(fact.id 별로 질문·카테고리 주소가 다르다).
  const linksLine = (items: GenrankLinkItem[]) => {
    if (items.length === 0) return null;
    const parts: Array<Node | string> = [el('span', { class: 'fact-links-label' }, ['GenRank.com 원문: '])];
    items.forEach((item, i) => {
      if (i > 0) parts.push(document.createTextNode(' · '));
      parts.push(
        el('a', { class: 'inline-link fact-link', href: item.url, target: '_blank', rel: 'noopener noreferrer' }, [
          item.label,
          ...(item.countText ? [` ${item.countText}`] : []),
          el('span', { 'aria-hidden': 'true' }, [' ↗']),
        ]),
      );
    });
    return el('p', { class: 'fact-links' }, parts);
  };

  for (const fact of snapshot.unspoken) {
    const tagText = fact.kind === 'sample' ? mockLabel : 'GenRank API에서 직접 센 값';
    const linkLine = linksLine(unspokenLinks(snapshot, fact.id));
    const li = el('li', { class: 'unspoken-fact', 'data-kind': fact.kind }, [
      el('div', { class: 'fact-head' }, [el('span', { class: 'fact-tag' }, [tagText])]),
      el('p', { class: 'fact-stat' }, [fact.stat]),
      el('p', { class: 'fact-statement' }, [fact.statement]),
      ...(linkLine ? [linkLine] : []),
    ]);
    list.append(li);
    // 셈 기준(근거)은 모바일 길이를 줄이려고 카드마다 붙이지 않고 목록 아래 접힘 블록에 모아 둔다.
    basisList.append(
      el('li', { class: 'fact-basis-item' }, [el('b', {}, [fact.stat]), ' — ', el('span', {}, [fact.basis])]),
    );
  }

  const children: Node[] = [
    list,
    el('details', { class: 'unspoken-basis' }, [
      el('summary', {}, [`${snapshot.unspoken.length}개 수치를 어떻게 셌나 — 셈 기준 보기`]),
      basisList,
    ]),
  ];

  const citations = snapshot.citationSummary;
  if (citations) {
    const details = el('details', { class: 'citation-index' });
    details.append(
      el('summary', {}, [
        `인용 출처 살펴보기 `,
        el('span', { class: 'summary-note' }, [
          `(답변 ${citations.answersTotal}편이 ${citations.total}건을 인용했고, 도메인은 ${citations.distinctDomains}곳이에요)`,
        ]),
      ]),
    );

    const domList = el('ol', { class: 'citation-domains' });
    for (const d of citations.topDomains) {
      domList.append(
        el('li', {}, [el('span', { class: 'citation-domain' }, [d.domain]), el('span', { class: 'citation-count' }, [`${d.count}건`])]),
      );
    }
    details.append(el('p', { class: 'micro' }, ['상위 인용 도메인']), domList);

    const typeLine = citations.types.map((t) => `${citationTypeLabel(t.type)} ${t.count}건`).join(' · ');
    details.append(el('p', { class: 'citation-types' }, [`유형별: ${typeLine}`]));

    children.push(details);
  }

  root.replaceChildren(...children);
}
