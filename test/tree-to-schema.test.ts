import { describe, expect, it } from 'vitest';
import { treeToSchema, type SchemaTree } from '../src';

describe('treeToSchema', () => {
  it('serializes a tree into canonical supported JSON Schema', () => {
    const tree: SchemaTree = {
      rootId: 'root',
      nodes: {
        root: {
          id: 'root',
          name: '',
          type: 'object',
          childIds: ['agentId', 'theme', 'mode'],
        },
        agentId: {
          id: 'agentId',
          name: 'agentId',
          type: 'string',
          required: true,
          description: 'Agent identifier',
        },
        theme: {
          id: 'theme',
          name: 'theme',
          type: 'object',
          childIds: ['font'],
        },
        font: {
          id: 'font',
          name: 'font',
          type: 'string',
        },
        mode: {
          id: 'mode',
          name: 'startMode',
          type: 'enum',
          nullable: true,
          enumValues: ['auto', 'manual'],
        },
      },
    };

    expect(treeToSchema(tree)).toEqual({
      type: 'object',
      properties: {
        agentId: {
          type: 'string',
          description: 'Agent identifier',
        },
        theme: {
          type: 'object',
          properties: {
            font: {
              type: 'string',
            },
          },
          required: [],
          additionalProperties: false,
        },
        startMode: {
          type: ['string', 'null'],
          enum: ['auto', 'manual', null],
        },
      },
      required: ['agentId'],
      additionalProperties: false,
    });
  });

  it('serializes arrays with exactly one item schema', () => {
    const tree: SchemaTree = {
      rootId: 'root',
      nodes: {
        root: {
          id: 'root',
          name: '',
          type: 'object',
          childIds: ['prompts'],
        },
        prompts: {
          id: 'prompts',
          name: 'initialPrompts',
          type: 'array',
          itemId: 'promptItem',
        },
        promptItem: {
          id: 'promptItem',
          name: '',
          type: 'object',
          childIds: ['text'],
        },
        text: {
          id: 'text',
          name: 'text',
          type: 'string',
          required: true,
        },
      },
    };

    expect(treeToSchema(tree)).toEqual({
      type: 'object',
      properties: {
        initialPrompts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: {
                type: 'string',
              },
            },
            required: ['text'],
            additionalProperties: false,
          },
        },
      },
      required: [],
      additionalProperties: false,
    });
  });
});
