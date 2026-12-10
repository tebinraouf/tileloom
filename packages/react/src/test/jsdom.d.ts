// The part of jsdom that Dashboard.server.test.tsx uses to read the server's HTML. jsdom ships
// no types of its own.
declare module 'jsdom' {
  export class JSDOM {
    constructor(html: string);
    readonly window: { document: Document };
  }
}
