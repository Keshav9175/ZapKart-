import { Link } from 'react-router';
import { Art, ButtonLink, EmptyState } from '@/zapkart';

/** Any address the website doesn't have. */
export function NotFoundPage() {
  return (
    <div className="mn-container py-16">
      <title>Page not found | ZapKart</title>
      <EmptyState art={<Art name="no-results" />} page title="We can’t find this page" text="The link may be old or typed wrong." actions={<ButtonLink as={Link} to="/" variant="primary" size="lg">Back to home</ButtonLink>} />
    </div>
  );
}
