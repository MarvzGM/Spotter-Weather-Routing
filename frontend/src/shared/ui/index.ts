// The shared UI parts — domain-free (the layer guard checks no business word appears here).
import './ui.css';

export { Button, useLockedAction, type ButtonKind, type ButtonProps } from './Button';
export { Card, Field, Segment, Switch, type FieldProps, type SegmentProps, type SwitchProps } from './form';
export { Icon, type IconName } from './icons';
export { PageFrame, type FrameState, type PageFrameProps } from './PageFrame';
export { Toast } from './Toast';
export {
  AlertLine, FactChips, MixBar, RowLine, Stats, mixWidths,
  type AlertLineProps, type Fact, type MixBarProps, type MixPart, type RowLineProps, type Stat,
} from './parts';
