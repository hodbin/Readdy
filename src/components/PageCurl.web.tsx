import type { ComponentRef, ReactNode } from 'react';
import type { View } from 'react-native';

/** The browser has no page curl: the pager is shown as it is. */
export const CURL_AVAILABLE = false;

export type CurlHost = {
  view: () => ComponentRef<typeof View> | null;
  has: (by: 1 | -1) => boolean;
  step: (by: 1 | -1) => boolean;
  taken: () => void;
};

export function PageCurl(props: {
  enabled: boolean;
  paper: string;
  host: CurlHost;
  children: ReactNode;
}) {
  return <>{props.children}</>;
}
