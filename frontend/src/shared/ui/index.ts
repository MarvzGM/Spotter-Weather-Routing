// The shared UI parts — domain-free (the layer guard checks no business word appears here).
import './ui.css';

export { Button, useLockedAction, type ButtonKind, type ButtonProps } from './Button';
export { Icon, type IconName } from './icons';
export { PageFrame, type FrameState, type PageFrameProps } from './PageFrame';
export {
  AlertLine, FactChips, MixBar, RowLine, Stats, mixWidths,
  type AlertLineProps, type Fact, type MixBarProps, type MixPart, type RowLineProps, type Stat,
} from './parts';
