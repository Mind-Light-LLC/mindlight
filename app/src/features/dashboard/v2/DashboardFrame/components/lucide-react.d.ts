// Module augmentation: lucide-react renders an accessible <title> element when a
// `title` prop is passed (see lucide-react runtime: props handling for "title"),
// but the shipped LucideProps type omits it. Declare it so verified-badge icons
// can keep their accessible titles without an escape hatch.
import 'lucide-react';

declare module 'lucide-react' {
  interface LucideProps {
    title?: string;
  }
}
