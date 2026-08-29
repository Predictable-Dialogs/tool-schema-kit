import { describe, expect, it } from 'vitest';
import { parseSupportedSchema, UnsupportedSchemaError } from '../src';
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
          enum: ['auto', 'manual', null],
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

  it('rejects null enum values unless the enum is nullable', () => {
    expect(() =>
      parseSupportedSchema({
        type: 'object',
        properties: {
          startMode: {
            type: 'string',
            enum: ['auto', null],
          },
        },
        required: [],
        additionalProperties: false,
      }),
    ).toThrow('Enum schema at "startMode" must contain only string values.');
  });

  it('rejects schema-valued additionalProperties', () => {
    expect(() =>
      parseSupportedSchema({
        type: 'object',
        properties: {},
        additionalProperties: { type: 'string' },
      }),
    ).toThrow(UnsupportedSchemaError);
  });
});
