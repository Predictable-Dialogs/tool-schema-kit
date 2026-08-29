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
          enum: ['auto', 'manual'],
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
});
