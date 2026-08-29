export class UnsupportedSchemaError extends Error {
  constructor(public readonly keyword: string, public readonly path: string) {
    super(
      `Unsupported schema keyword "${keyword}" at "${path}". This tool only supports: object, properties, string, number, integer, boolean, array, items, required, enum, description, and nullable ([T, "null"]) types.`,
    );
    this.name = 'UnsupportedSchemaError';
  }
}
