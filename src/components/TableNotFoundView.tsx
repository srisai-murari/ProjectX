import React from 'react';
import { useNavigate } from 'react-router-dom';

interface TableNotFoundViewProps {
  tableLabel?: string | null;
  mode?: 'table' | 'route';
}

export const TableNotFoundView: React.FC<TableNotFoundViewProps> = ({
  tableLabel,
  mode = 'table',
}) => {
  const navigate = useNavigate();

  const isRoute = mode === 'route';
  const heading = isRoute
    ? 'Page Not Found'
    : `${tableLabel ?? 'This Table'} Not Found`;
  const description = isRoute
    ? 'The link you followed does not match any page at Katsu. Return to the reception menu to browse dishes or select an open table.'
    : `${tableLabel ?? 'That table'} does not exist on Katsu’s dining floor. Double-check the QR code at your table or return to the reception menu to pick an active table.`;

  return (
    <div className="min-h-[calc(100vh-3rem)] w-full max-w-5xl mx-auto bg-light-surface flex flex-col items-center justify-center px-4 py-12">
      <div
        role="alert"
        className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-7 text-center flex flex-col items-center gap-3 shadow-sm"
      >
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-surface-container border border-light-outline-variant">
          <span
            className="material-symbols-outlined text-base text-light-primary"
            aria-hidden="true"
          >
            error_outline
          </span>
          <span className="font-mono text-xs font-bold tracking-wider text-light-primary uppercase">
            Error 404
          </span>
        </div>

        <p className="font-mono text-5xl font-bold text-light-on-surface tracking-tight tabular-nums leading-none mt-1">
          404
        </p>

        <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-tight">
          {heading}
        </h1>

        <p className="font-body text-sm text-light-on-surface-variant text-pretty">
          {description}
        </p>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-2 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-sm font-semibold transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            restaurant_menu
          </span>
          <span>Back to Reception Menu</span>
        </button>
      </div>
    </div>
  );
};
