import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { Alert, Badge, Button, Card } from '../../components/ui/Primitives';

/**
 * Honest placeholder for Phase 2-6 modules per PRODUCT_SPEC.md Section 35:
 * "Future module navigation may be clearly labeled unavailable, not falsely functional."
 */
export function FuturePhasePage({ moduleMeta }) {
  return (
    <div className="mx-auto max-w-2xl space-y-5 py-6">
      <Card className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-[var(--crow-accent-lavender)]" />
            <h1 className="text-xl font-bold text-[var(--crow-text-primary)]">
              {moduleMeta.label}
            </h1>
          </div>
          <Badge tone="warning">Unavailable · Scheduled for Phase {moduleMeta.phase}</Badge>
        </div>

        <p className="text-sm text-[var(--crow-text-secondary)]">{moduleMeta.description}</p>

        <Alert tone="info" title="Phase 1 Scope Boundary">
          Only Phase 1 (Foundation) is authorized and active right now. This destination is reserved in the persistent navigation and will be implemented in Phase {moduleMeta.phase} after your visual review and approval.
        </Alert>

        <div className="flex flex-wrap gap-2 pt-2">
          <Link to="/">
            <Button size="sm">Return to Student Home</Button>
          </Link>
          <Link to="/preparation">
            <Button variant="secondary" size="sm">
              Open My Preparation
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
