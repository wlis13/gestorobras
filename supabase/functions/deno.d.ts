declare namespace Deno {
  export const env: {
    get(key: string): string | undefined;
  };

  export function serve(
    handler: (request: Request) => Response | Promise<Response>
  ): void;

  export function readTextFile(path: string | URL): Promise<string>;

  export function readDir(path: string | URL): AsyncIterable<{
    name: string;
    isFile: boolean;
    isDirectory: boolean;
    isSymlink: boolean;
  }>;
}
