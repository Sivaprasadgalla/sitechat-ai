import Link from "next/link";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-soft">It may have been deleted, or the address is wrong.</p>
      <Link href="/" className="btn btn-main mt-6">Go to overview</Link>
    </main>
  );
}
