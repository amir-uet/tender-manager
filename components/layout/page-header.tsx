// =====================================================================
//  components/layout/page-header.tsx
//  Standard title block at the top of each page, so every screen lines
//  up the same way.  `actions` is an optional slot on the right for
//  buttons such as "New tender" (used from Milestone 2).
//
//      <PageHeader title="Tenders" description="All bids in progress" />
// =====================================================================

type Props = {
  title: string;
  description?: string;
  actions?: React.ReactNode;
};

export function PageHeader({ title, description, actions }: Props) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}
