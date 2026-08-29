import { describe, expect, it } from 'vitest';
import { parseSupportedSchema } from '../src';
import { getChild, getRootChildren } from './test-utils';

describe('parseSupportedSchema', () => {
  it('parses supported nested object, array, enum, description, and nullable fields', () => {
    const tree = parseSupportedSchema({
      type: 'object',
      properties: {
        agentId: {
          type: 'string',
          description: 'Agent identifier',
        },
        startMode: {
          type: ['string', 'null'],
          enum: ['auto', 'manual'],
        },
        initialPrompts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              icon: { type: 'string' },
            },
            required: ['text'],
            additionalProperties: false,
          },
        },
      },
      required: ['agentId'],
      additionalProperties: false,
    });

    const rootChildren = getRootChildren(tree);
    const agentId = rootChildren.find((field) => field.name === 'agentId');
    const startMode = rootChildren.find((field) => field.name === 'startMode');
    const prompts = rootChildren.find((field) => field.name === 'initialPrompts');
    const item = tree.nodes[prompts?.itemId || ''];

    expect(agentId).toMatchObject({
      type: 'string',
      description: 'Agent identifier',
      required: true,
    });
    expect(startMode).toMatchObject({
      type: 'enum',
      nullable: true,
      enumValues: ['auto', 'manual'],
    });
    expect(prompts?.type).toBe('array');
    expect(getChild(tree, item, 'text').required).toBe(true);
  });

});
