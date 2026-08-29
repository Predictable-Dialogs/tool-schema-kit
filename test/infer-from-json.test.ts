import { describe, expect, it } from 'vitest';
import { inferTreeFromJson } from '../src';
import { getChild, getRootChildren } from './test-utils';

describe('inferTreeFromJson', () => {
  it('infers primitive fields from an object payload', () => {
    const tree = inferTreeFromJson({
      name: 'Acme',
      rating: 4.5,
      seats: 12,
      active: true,
      externalId: null,
    });

    const fields = getRootChildren(tree);

    expect(fields.map((field) => [field.name, field.type, field.required])).toEqual([
      ['name', 'string', false],
      ['rating', 'number', false],
      ['seats', 'integer', false],
      ['active', 'boolean', false],
      ['externalId', 'string', false],
    ]);
    expect(fields.find((field) => field.name === 'externalId')?.nullable).toBe(true);
  });

  it('infers nested objects and arrays', () => {
    const tree = inferTreeFromJson({
      theme: {
        general: {
          font: 'Inter',
        },
      },
      initialPrompts: [
        { text: 'Hello', icon: 'spark' },
        { text: 'Book a call' },
      ],
    });

    const rootChildren = getRootChildren(tree);
    const theme = rootChildren.find((field) => field.name === 'theme');
    const initialPrompts = rootChildren.find((field) => field.name === 'initialPrompts');
    const item = tree.nodes[initialPrompts?.itemId || ''];

    expect(theme?.type).toBe('object');
    expect(getChild(tree, theme!, 'general').type).toBe('object');
    expect(getChild(tree, getChild(tree, theme!, 'general'), 'font').type).toBe('string');
    expect(initialPrompts?.type).toBe('array');
    expect(item.type).toBe('object');
    expect(getChild(tree, item, 'text').type).toBe('string');
    expect(getChild(tree, item, 'icon').type).toBe('string');
  });

  it('preserves nullable fields when merging array object samples', () => {
    const tree = inferTreeFromJson({
      items: [{ id: null }, { id: 'item_123' }],
    });

    const items = getRootChildren(tree).find((field) => field.name === 'items');
    const item = tree.nodes[items?.itemId || ''];
    const id = getChild(tree, item, 'id');

    expect(id.type).toBe('string');
    expect(id.nullable).toBe(true);
  });

  it('keeps root as an empty object for non-object samples', () => {
    const tree = inferTreeFromJson(['not', 'a', 'payload']);

    expect(tree.nodes[tree.rootId].type).toBe('object');
    expect(tree.nodes[tree.rootId].childIds).toEqual([]);
  });
});
