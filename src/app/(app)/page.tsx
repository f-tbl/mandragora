import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { logout } from "./actions";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-6 px-6 py-10 text-center">
      <h1 className="text-2xl font-semibold">Mandrágora</h1>
      <p className="text-lg">
        Saca una foto del cultivo y te ayudamos a identificar el problema.
      </p>
      <Link
        href="/diagnosticos/nuevo"
        className={buttonVariants({ className: "h-14 w-full text-lg" })}
      >
        Nuevo diagnóstico
      </Link>
      <Link
        href="/campos"
        className={buttonVariants({
          variant: "outline",
          className: "h-14 w-full text-lg",
        })}
      >
        Mis campos
      </Link>
      <form action={logout}>
        <Button type="submit" variant="outline" className="h-12 px-6 text-base">
          Cerrar sesión
        </Button>
      </form>
    </main>
  );
}
