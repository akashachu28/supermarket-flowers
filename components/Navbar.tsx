import Link from "next/link";

export default function Navbar() {
  return (
    <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-6">
      <div className="flex items-center gap-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          </span>
          <span className="text-base font-semibold text-slate-900">ShrinkShield</span>
        </Link>
        <span className="hidden h-5 w-px bg-slate-200 sm:block" />
        <span className="hidden text-sm text-slate-500 sm:block">Sample Supermarket 04</span>
      </div>

      {/* Mobile navigation (sidebar is hidden on small screens) */}
      <nav className="flex items-center gap-1 md:hidden" aria-label="Mobile">
        <Link href="/" className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
          Live
        </Link>
        <Link href="/logs" className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
          Logs
        </Link>
      </nav>

      <div className="hidden items-center gap-3 md:flex">
        <span className="text-sm text-slate-500">Store manager</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-medium text-slate-700">
          SM
        </span>
      </div>
    </header>
  );
}
