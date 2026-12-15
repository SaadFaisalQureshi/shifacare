import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AppHeader } from "@/components/app-header";

export default function NotFound() {
  return (
    <>
      <AppHeader />
      <main id="main-content" className="clinic-shell">
        <section className="clinic-not-found">
          <h1>Page not found</h1>
          <Link href="/">Back to ShifaCare <ArrowRight aria-hidden /></Link>
        </section>
      </main>
    </>
  );
}
