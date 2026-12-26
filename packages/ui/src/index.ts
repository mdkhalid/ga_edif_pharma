/**
 * @medichain/ui
 *
 * Shared web primitives. shadcn/ui's philosophy — components you own rather than a
 * versioned dependency — applied at package scope so the website and the admin
 * portal cannot drift apart visually.
 *
 * The mobile app does NOT consume this package: React Native renders its own views
 * and cannot render DOM elements. Mobile shares only the design tokens.
 */

export { cn } from './lib/cn';
export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from './components/button';
export {
  linkButtonClasses,
  type LinkButtonOptions,
} from './components/link-button';
export { Input, type InputProps } from './components/input';
export { Select, type SelectProps } from './components/select';
export { Textarea, type TextareaProps } from './components/textarea';
export { Checkbox, type CheckboxProps } from './components/checkbox';
export { Label } from './components/label';
export {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  type CardVariant,
  type CardSize,
} from './components/card';
export { Alert, AlertDescription, AlertTitle, type AlertVariant } from './components/alert';
export { Badge, type BadgeProps, type BadgeVariant } from './components/badge';
export { EmptyState, type EmptyStateProps } from './components/empty-state';
export { PageHeader, type PageHeaderProps } from './components/page-header';
export { Skeleton } from './components/skeleton';
export { StatTile, type StatTileProps } from './components/stat-tile';
export {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from './components/table';
