import { lazy, type ComponentType } from 'react';

type ModuleWithDefault<TProps extends object> = {
  default: ComponentType<TProps>;
};

type RouteImport<TProps extends object> = () => Promise<ModuleWithDefault<TProps>>;

export function lazyRoute<TProps extends object = Record<string, never>>(
  importer: RouteImport<TProps>,
) {
  return lazy(importer);
}

export function lazyNamedRoute<TModule, TName extends keyof TModule, TProps extends object>(
  importer: () => Promise<TModule>,
  exportName: TName,
) {
  return lazy(async () => {
    const mod = await importer();
    return { default: mod[exportName] as ComponentType<TProps> };
  });
}
