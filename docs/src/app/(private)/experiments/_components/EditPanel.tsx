import * as React from 'react';
import clsx from 'clsx';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, extname, resolve } from 'node:path';
import type { DemoFile } from 'docs/src/blocks/Demo';
import { SandboxLink } from './SandboxLink';
import buttonClasses from './Button.module.css';

/**
 * Looks for local imports in the file content and resolves them to absolute paths.
 *
 * @param content JS/TS file content.
 * @param baseDirectory Directory the file is located in.
 */
function getLocalImports(content: string, baseDirectory: string): string[] {
  const localPaths = [
    // import { foo } from './foo'
    ...(content.match(/from ['"]\.\.?\/[^'"]+['"]/g)?.map((match) => match.slice(6, -1)) ?? []),
    // import './foo'
    ...(content.match(/import ['"]\.\.?\/[^'"]+['"]/g)?.map((match) => match.slice(8, -1)) ?? []),
  ];

  return localPaths.map((file) => resolve(baseDirectory, file));
}

/**
 * Lists all the dependencies of the provided files, including transitive dependencies (only in case of JS/TS files).
 *
 * @param paths Paths to the files to read.
 * @param preferTs Whether to prefer TS files over JS files when resolving extensionless imports.
 */
export async function getDependencyFiles(
  paths: string[],
  preferTs: boolean,
  visited: Set<string> = new Set(),
): Promise<DemoFile[]> {
  const files = await Promise.all(
    paths.map(async (path) => {
      let extension = extname(path);

      // An import such as `./index.parts` has an extension but still names `index.parts.ts`.
      if (extension === '' || !existsSync(path)) {
        path = resolveImportedFile(path, preferTs);
        extension = extname(path);
      }

      if (visited.has(path)) {
        return [];
      }
      visited.add(path);

      let type: string;
      if (extension === '.ts' || extension === '.tsx') {
        type = 'ts';
      } else if (extension === '.js' || extension === '.jsx') {
        type = 'js';
      } else {
        type = extension.slice(1);
      }

      const content = await readFile(path, 'utf-8');

      const canHaveDependencies = type === 'ts' || type === 'js';
      const transitiveDependencies = canHaveDependencies
        ? await getDependencyFiles(getLocalImports(content, dirname(path)), type === 'ts', visited)
        : [];

      return [
        {
          name: basename(path),
          content,
          path,
          type,
        } satisfies DemoFile,
        ...transitiveDependencies,
      ];
    }),
  );

  return files.flat();
}

/**
 * Resolves an import path to a file by adding one of the supported extensions to it, or by looking
 * for an index file in the directory it names.
 *
 * @param filePath The import path, resolved to an absolute path.
 * @param preferTs Whether to prefer TS files over JS files.
 */
function resolveImportedFile(filePath: string, preferTs: boolean): string {
  const extensions = preferTs
    ? ['.tsx', '.ts', '.jsx', '.js', '.json']
    : ['.jsx', '.js', '.tsx', '.ts', '.json'];

  for (const extension of extensions) {
    const fullPath = `${filePath}${extension}`;
    if (existsSync(fullPath)) {
      return fullPath;
    }
  }

  for (const extension of extensions) {
    const fullPath = `${filePath}/index${extension}`;
    if (existsSync(fullPath)) {
      return fullPath;
    }
  }

  if (extname(filePath) !== '') {
    throw new Error(`Could not find the imported file ${filePath}.`);
  }

  throw new Error(
    `Could not find the file ${filePath} with any of the supported extensions: ${extensions.join(', ')}.`,
  );
}

const currentDirectory = dirname(fileURLToPath(import.meta.url));

/**
 * Builds a URL that opens a local file in VS Code.
 *
 * @param filePath Absolute path to the file.
 */
function getVSCodeUrl(filePath: string): string {
  const normalizedPath = filePath.replaceAll('\\', '/');
  const absolutePath = normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`;
  return `vscode://file${encodeURI(absolutePath)}`;
}

export function EditPanel(props: EditPanelProps) {
  const { experimentPath, ...otherProps } = props;

  const dependencies = getDependencyFiles(
    [
      experimentPath,
      resolve(currentDirectory, './SettingsPanel.tsx'),
      resolve(currentDirectory, '../_css/reset.css'),
      resolve(currentDirectory, '../_css/theme.css'),
    ],
    true,
  );

  return (
    <div {...otherProps}>
      {process.env.NODE_ENV !== 'production' && (
        <a
          href={getVSCodeUrl(experimentPath)}
          className={clsx(buttonClasses.root, buttonClasses.text, buttonClasses.fullWidth)}
        >
          Open in VS Code
        </a>
      )}
      {/* Keep the sidebar in place while the experiment's source files stream in. */}
      <React.Suspense fallback={<SandboxLink disabled />}>
        <SandboxLink files={dependencies} />
      </React.Suspense>
    </div>
  );
}

interface EditPanelProps extends React.HTMLAttributes<HTMLDivElement> {
  experimentPath: string;
}
