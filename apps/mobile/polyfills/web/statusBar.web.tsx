/** Router 58 reads the vertical status-bar edge; Expo returns null on web. */
export { useVerticalBarEdgeIOS } from 'expo-status-bar';

import React from 'react';
import {
  StatusBar as ExpoStatusBar,
  type StatusBarStyle,
  type StatusBarAnimation,
  type StatusBarProps,
} from 'expo-status-bar';
import * as ExpoSB from 'expo-status-bar';

export const StatusBar = React.forwardRef<any, StatusBarProps>(function StatusBar(
  { style = 'auto', ...props },
  _ref
) {

  return <ExpoStatusBar style={style} {...props} />;
});

export const setStatusBarStyle = (style: StatusBarStyle, animated?: boolean) =>
  ExpoSB.setStatusBarStyle(style, animated);

export const setStatusBarHidden = (hidden: boolean, animation?: StatusBarAnimation) =>
  ExpoSB.setStatusBarHidden(hidden, animation);

export type { StatusBarStyle, StatusBarAnimation, StatusBarProps };
