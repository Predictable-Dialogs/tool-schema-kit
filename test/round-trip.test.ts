import { describe, expect, it } from 'vitest';
import { parseSupportedSchema, treeToSchema } from '../src';

describe('schema round trip', () => {
  it('round-trips a supported canonical schema', () => {
    const schema = {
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
        theme: {
          type: 'object',
          properties: {
            general: {
              type: 'object',
              properties: {
                font: { type: 'string' },
                scale: { type: 'number' },
              },
              required: ['font'],
              additionalProperties: false,
            },
          },
          required: [],
          additionalProperties: false,
        },
        initialPrompts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              icon: { type: ['string', 'null'] },
            },
            required: ['text'],
            additionalProperties: false,
          },
        },
      },
      required: ['agentId'],
      additionalProperties: false,
    };

    expect(treeToSchema(parseSupportedSchema(schema))).toEqual(schema);
  });

  it('defaults omitted additionalProperties to false and preserves explicit true', () => {
    const schema = {
      type: 'object',
      properties: {
        profile: {
          type: 'object',
          properties: {
            name: { type: 'string' },
          },
        },
        metadata: {
          type: 'object',
          properties: {
            source: { type: 'string' },
          },
          additionalProperties: true,
        },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
            },
            additionalProperties: true,
          },
        },
      },
    };

    expect(treeToSchema(parseSupportedSchema(schema))).toEqual({
      type: 'object',
      properties: {
        profile: {
          type: 'object',
          properties: {
            name: { type: 'string' },
          },
          required: [],
          additionalProperties: false,
        },
        metadata: {
          type: 'object',
          properties: {
            source: { type: 'string' },
          },
          required: [],
          additionalProperties: true,
        },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
            },
            required: [],
            additionalProperties: true,
          },
        },
      },
      required: [],
      additionalProperties: false,
    });
  });
});
