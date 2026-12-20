import { describe, expect, it } from 'vitest';
import { CLOSED_PREVIEW, typePreviewReducer } from './typePreviewReducer';
import type { TypePreview, TypePreviewAction } from './typePreviewReducer';

const link = { id: 'link' } as HTMLAnchorElement;
const otherLink = { id: 'other' } as HTMLAnchorElement;

const hovered: TypePreview = { status: 'hovered', slug: 'a', anchor: link, openedAt: 1000 };
const pinned: TypePreview = { status: 'pinned', slug: 'a', anchor: link };

const hoverOther: TypePreviewAction = { type: 'hover', slug: 'b', anchor: otherLink, time: 1200 };
const press: TypePreviewAction = { type: 'press', slug: 'a', anchor: link, time: 1200 };
const latePress: TypePreviewAction = { ...press, time: 1500 };
const pressOther: TypePreviewAction = { type: 'press', slug: 'b', anchor: otherLink, time: 1200 };
const follow: TypePreviewAction = { type: 'follow', slug: 'b' };

const hoveredOther = { status: 'hovered', slug: 'b', anchor: otherLink, openedAt: 1200 };
const pinnedOther = { status: 'pinned', slug: 'b', anchor: otherLink };
const followed = { status: 'pinned', slug: 'b', anchor: link };
const closed = { status: 'closed' };

describe('typePreviewReducer', () => {
  it.each([
    { name: 'hovering opens', from: CLOSED_PREVIEW, action: hoverOther, to: hoveredOther },
    { name: 'pressing opens', from: CLOSED_PREVIEW, action: press, to: pinned },
    { name: 'hovering another link moves', from: hovered, action: hoverOther, to: hoveredOther },
    { name: 'pressing right after hovering pins', from: hovered, action: press, to: pinned },
    { name: 'pressing long after hovering closes', from: hovered, action: latePress, to: closed },
    { name: 'pressing another link moves', from: hovered, action: pressOther, to: pinnedOther },
    { name: 'following a link pins in place', from: hovered, action: follow, to: followed },
    { name: 'leaving closes', from: hovered, action: { type: 'leave' }, to: closed },
    { name: 'dismissing closes', from: hovered, action: { type: 'close' }, to: closed },
  ] as const)('$name a $from.status preview', ({ from, action, to }) => {
    expect(typePreviewReducer(from, action)).toEqual(to);
  });

  it.each([
    { name: 'pressing the same link closes', from: pinned, action: press, to: closed },
    { name: 'pressing another link moves', from: pinned, action: pressOther, to: pinnedOther },
    { name: 'following a link updates', from: pinned, action: follow, to: followed },
    { name: 'dismissing closes', from: pinned, action: { type: 'close' }, to: closed },
  ] as const)('$name a pinned preview', ({ from, action, to }) => {
    expect(typePreviewReducer(from, action)).toEqual(to);
  });

  it.each([
    { name: 'hovering another link', from: pinned, action: hoverOther },
    { name: 'leaving', from: pinned, action: { type: 'leave' } },
    { name: 'leaving', from: CLOSED_PREVIEW, action: { type: 'leave' } },
    { name: 'following a link', from: CLOSED_PREVIEW, action: follow },
  ] as const)('ignores $name when $from.status', ({ from, action }) => {
    expect(typePreviewReducer(from, action)).toBe(from);
  });
});
