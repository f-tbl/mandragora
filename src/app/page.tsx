import { Button } from "@/components/ui/button";
import { logout } from "@/lib/auth/actions";

// shortcut: placeholder until the diagnosis screen exists (SPEC §3).
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <h1 className="text-2xl font-semibold">Mandrágora</h1>
      <p>Muy pronto vas a poder diagnosticar tus cultivos desde aquí.</p>
      <form action={logout}>
        <Button type="submit" variant="outline" className="h-12 px-6 text-base">
          Cerrar sesión
        </Button>
      </form>
    </main>
  );
}
