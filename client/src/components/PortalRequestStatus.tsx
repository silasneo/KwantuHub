import type { ReactNode } from "react";

type RequestState = { error?: { message: string } | null; isLoading?: boolean; isPending?: boolean; isSuccess?: boolean };
export function PortalRequestStatus({ queries = [], mutations = [], onRetry, children }: {
  queries?: RequestState[];
  mutations?: RequestState[];
  onRetry: () => void;
  children?: ReactNode;
}) {
  // Mutation success/failure is reported via toasts (see lib/mutationFeedback); this banner covers data loading.
  const errors = Array.from(new Set(queries.flatMap(request => request.error ? [request.error.message] : [])));
  if (errors.length) return <div role="alert" className="mb-5 rounded border border-red-300 bg-red-50 p-4 text-sm text-red-800">
    <p className="font-bold">Some information could not be loaded.</p>
    {errors.map(message => <p key={message}>{message}</p>)}
    <button type="button" className="underline mt-2" onClick={onRetry}>Retry loading</button>
    {children}
  </div>;
  if (queries.some(query => query.isLoading)) return <p role="status" className="mb-4">Loading workspace information…</p>;
  if (mutations.some(mutation => mutation.isPending)) return <p role="status" className="mb-4">Saving changes…</p>;
  return null;
}
