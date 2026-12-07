import type { ReactNode } from 'react'

type SourcesLayoutProps = {
  children: ReactNode
  sources: ReactNode
}

/**
 * Puts an answer and its citations side by side at the `lg` width, and the citations under the answer below it.
 */
export function SourcesLayout({ children, sources }: SourcesLayoutProps) {
  if (!sources) return <div className="mt-10 pb-20">{children}</div>

  return (
    <div className="mt-10 grid grid-cols-1 items-start gap-x-8 gap-y-10 pb-20 lg:grid-cols-[minmax(0,1fr)_25rem] lg:pb-0">
      <div className="min-w-0 lg:pb-20">{children}</div>
      {sources}
    </div>
  )
}
