import { describe, expect, it } from 'vitest';
import { parseReply, sourceMarker, type Segment } from './reply';

const known = (id: string) => ['budapest-parliament', 'vienna-schoenbrunn'].includes(id);
const parse = (text: string) => parseReply(text, known);
const texts = (segments: Segment[]) => segments.flatMap((s) => (s.type === 'text' ? [s.text] : [])).join('');

const REPLY = `Start with the Parliament.
[[add:budapest-parliament]]
Then a slow boat [the small one] at dusk.
[[idea:Danube boat at dusk|evening|60]]
[[idea:Tea somewhere warm|afternoon|?]]
Check the hours first.

[[source:Parliament: visits|https://www.parlament.hu/en/visit?a=1|2]]`.replace('|2]]', ']]');

const PARTS: Segment[] = [
  { type: 'text', text: 'Start with the Parliament.\n' },
  { type: 'add', refId: 'budapest-parliament' },
  { type: 'text', text: '\nThen a slow boat [the small one] at dusk.\n' },
  { type: 'idea', title: 'Danube boat at dusk', slot: 'evening', costCad: 60 },
  { type: 'idea', title: 'Tea somewhere warm', slot: 'afternoon', costCad: null },
  { type: 'text', text: '\nCheck the hours first.\n\n' },
  { type: 'source', title: 'Parliament: visits', url: 'https://www.parlament.hu/en/visit?a=1' },
];

describe('parseReply', () => {
  it('cuts a reply into words and buttons', () => {
    expect(parse(REPLY)).toEqual(PARTS);
  });

  it('never shows half a marker, wherever the reply has got to', () => {
    let before: Segment[] = [];
    for (let end = 0; end <= REPLY.length; end++) {
      const now = parse(REPLY.slice(0, end));
      expect(texts(now)).not.toMatch(/\[\[|\]\]|add:|idea:|source:|\|/);
      // What is on the page stays there: words only get longer and buttons never vanish.
      expect(texts(now).startsWith(texts(before))).toBe(true);
      const buttons = (all: Segment[]) => all.filter((s) => s.type !== 'text');
      expect(buttons(now).slice(0, buttons(before).length)).toEqual(buttons(before));
      before = now;
    }
    expect(before).toEqual(PARTS);
  });

  it.each([
    ['an id we do not have', '[[add:budapest-atlantis]]'],
    ['an empty id', '[[add:]]'],
    ['a kind we do not have', '[[book:budapest-parliament]]'],
    ['no kind', '[[budapest-parliament]]'],
    ['nothing inside', '[[]]'],
    ['an idea with no price', '[[idea:Boat|evening]]'],
    ['an idea at a strange time', '[[idea:Boat|midnight|60]]'],
    ['an idea with a price in words', '[[idea:Boat|evening|cheap]]'],
    ['an idea with no name', '[[idea: |evening|60]]'],
    ['a script link', '[[source:Tickets|javascript:alert(1)]]'],
    ['a data link', '[[source:Tickets|data:text/html,hi]]'],
    ['a link with no site', '[[source:Tickets|/tickets]]'],
    ['a source with no title', '[[source:|https://example.com]]'],
    ['only one closing bracket', '[[add:budapest-parliament]'],
  ])('quietly drops %s', (_, marker) => {
    expect(parse(`Before ${marker}\nafter`)).toEqual([{ type: 'text', text: 'Before \nafter' }]);
  });

  it('forgives small slips in the way a marker is written', () => {
    expect(parse('[[ Add: vienna-schoenbrunn ]]')).toEqual([{ type: 'add', refId: 'vienna-schoenbrunn' }]);
    expect(parse('[[[add:vienna-schoenbrunn]]]')).toEqual([{ type: 'add', refId: 'vienna-schoenbrunn' }]);
    expect(parse('[[idea: Picnic [by the lake] | Afternoon | $25 ]]')).toEqual([{ type: 'idea', title: 'Picnic [by the lake]', slot: 'afternoon', costCad: 25 }]);
    expect(parse('[[idea:Free walk|morning|0]]')).toMatchObject([{ costCad: 0 }]);
  });

  it('keeps the date of something that happens on one day', () => {
    expect(parse('[[idea:Brass concert|evening|180|2027-03-16]]')).toMatchObject([{ title: 'Brass concert', date: '2027-03-16' }]);
    expect(parse('[[idea:Brass concert|evening|180|next Tuesday]]')).toMatchObject([{ title: 'Brass concert', date: undefined }]);
  });

  it('shows plain text without bold marks or gaps between buttons', () => {
    expect(parse('Try **Schönbrunn** first')).toEqual([{ type: 'text', text: 'Try Schönbrunn first' }]);
    expect(parse('Try *')).toEqual([{ type: 'text', text: 'Try ' }]);
    expect(parse('[[add:vienna-schoenbrunn]]\n\n**[[add:budapest-parliament]]**')).toHaveLength(2);
    expect(parse(' \n')).toEqual([]);
  });
});

describe('sourceMarker', () => {
  it.each([
    ['Hours | Parliament [official]', 'https://example.com/a|b[1]', 'Hours Parliament official', 'https://example.com/a%7Cb%5B1%5D'],
    ['  Two\nlines ', 'http://example.com/', 'Two lines', 'http://example.com/'],
    ['[]', 'https://www.wien.info/en', 'www.wien.info', 'https://www.wien.info/en'],
  ])('survives a page title like %j', (title, url, shown, link) => {
    expect(parse(sourceMarker(title, url))).toEqual([{ type: 'source', title: shown, url: link }]);
  });
});
