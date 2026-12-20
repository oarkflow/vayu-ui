// Vayu UI — one entry point. Everything imports from "vayu-ui":
//   import { signal, mount, createRouter, defineStore, createQuery,
//            createForm, renderToString } from "vayu-ui";
// The one exception is the build-time compiler (typescript peer dependency):
// load it in Node scripts with `await loadCompiler()`. App code never does.
import { VERSION } from "./version.js";
import type { JSXIntrinsicElements as VayuJSXIntrinsicElements } from "./core/jsx-types.js";
export { VERSION };
export type { ReadonlySignal, Signal, SignalOptions, Owner, Context } from "./core/reactive.js";
export {
  useState, useEffect, useMemo, useRef, useReducer, useCallback, useId, useTransition,
  useLayoutEffect, useDeferredValue, useSyncExternalStore, useImperativeHandle, memo, forwardRef,
} from "./core/hooks.js";
export type {
  ReactNode, VayuNode, Component, FC, ComponentType, PropsWithChildren, SetState,
} from "./core/hooks.js";
export type {
  JSXBaseAttributes, JSXChild, JSXClassValue, JSXEventHandler, JSXInputAttributes, JSXIntrinsicElements,
  JSXStyle, JSXSVGAttributes, JSXValue, VayuComponentBaseProps,
} from "./core/jsx-types.js";
export {
  signal, createSignal, computed, createMemo, createEffect, createRenderEffect,
  effect, batch, startTransition, untrack, onCleanup, onMount,
  createRoot, createOwner, disposeOwner, getOwner, runWithOwner,
  createContext, useContext, setContextValue, createUniqueId,
  flushEffects, isServer, __namedSignals, onGlobalError,
} from "./core/reactive.js";
export {
  h, Fragment, createComponent, mount, render, hydrate, hydrateIslands,
  insert, insertText, template, bindText, bindAttr, bindClass, bindClassList, bindStyle,
  bindTextContent, spread, applyProp, setAttr, on, delegate,
  Show, Switch, Match, For, Index, Portal, ErrorBoundary, Suspense, Dynamic,
  injectStyle, hot, updateHot, hotInstanceCount,
  claimEl, insertClaim, insertClaimOnce,
} from "./dom/runtime.js";

// Router, store, data, forms, server, devtools, testing — everything from
// the main entry. Subpath imports still work but are never required, and
// tree-shaking ships only what you use.
export {
  createRouter, useRouter, useLocation, useParams, useNavigate,
  useLoaderData, useSearchParams, lazy, Router, Outlet, Link,
} from "./router/index.js";
export {
  createStore, unwrap, reconcile, defineStore, getStore, listStores,
} from "./state/store.js";
export {
  type QueryOptions, type QuerySnapshot, QueryClient, defaultQueryClient, createQuery, createMutation,
  createResource, serverFn,
} from "./data/query.js";
export {
  createForm, useForm, Controller, useController, useFieldArray,
  FormProvider, useFormContext, validateWith, validators,
  required, email, minLength, maxLength, pattern, min, max,
} from "./forms/index.js";
export type { FieldError, RegisterOptions, UseFormOptions, UseFormReturn } from "./forms/index.js";
export {
  generateCss, extractClasses, expandApply, cx, cn, classNames,
  injectCss, useUtilities, observeUtilities, preflightCss, normalizeCss,
} from "./styles/index.js";
export type { CssTheme, GenerateCssOptions } from "./styles/index.js";
export { installShims, normalizeValue } from "./core/shim.js";
export {
  escapeHtml, escapeAttr, serializeState,
  renderToString, renderToStream, renderToReadableStream,
  Island, action, resumeLoaderScript,
  defineServerFn, handleServerFn, createRequestHandler, createNodeHandler,
  prerender, renderPage,
} from "./server/index.js";
export { useHead } from "./head/index.js";
export type { HeadInput, HeadTag } from "./head/index.js";
export { isSafeUrl } from "./core/security.js";
export { mountDevtools } from "./devtools/index.js";
export {
  render as testRender, cleanup as testCleanup,
  queryByText, getByText, getByRole, fireEvent, waitFor,
} from "./testing/index.js";

import { mount as __mount, hydrate as __hydrate } from "./dom/runtime.js";
/**
 * The simple way in:
 *   createApp(App).mount(document.getElementById("app"));
 *   createApp(App).hydrate(document.getElementById("app"));
 */
export function createApp(component: any): {
  mount(container: Element): () => void;
  hydrate(container: Element): (() => void) & { mismatches: number; claimed: number };
} {
  return {
    mount: (container: any) => __mount(component, container),
    hydrate: (container: any) => __hydrate(component, container),
  };
}

/** Build-time only (Node): load the TSX compiler without a subpath import. */
export async function loadCompiler() {
  return import("./compiler.js");
}

declare global {
  namespace JSX {
    type Element = import("./core/jsx-types.js").JSXChild;
    interface ElementChildrenAttribute { children: {} }
    interface IntrinsicElements extends VayuJSXIntrinsicElements {}
  }
}

export { sanitizeHtml } from "./core/sanitize.js";
export type { SanitizeOptions } from "./core/sanitize.js";
export { createI18n, I18nProvider, useI18n, isRtl } from "./i18n/index.js";
export type { I18n, I18nOptions, Messages } from "./i18n/index.js";
export * from "./components/index.js";
export { Icon, IconBase, IconContext, GenIcon, createIcon } from "./icons.js";
export type { IconProps, IconBaseProps, IconDefaults, IconTree, IconType } from "./icons.js";
